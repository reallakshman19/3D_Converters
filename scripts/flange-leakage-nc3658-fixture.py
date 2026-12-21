"""Build tests/fixtures/flange-leakage-nc3658-cases.json.

Usage: python3 -I scripts/flange-leakage-nc3658-fixture.py \
    "<CRF-4-1>/Stress tool box/Flange leakage/Ithaca NC-3658.3 Flange Allowables-D15C.xlsx" \
    tests/fixtures/flange-leakage-nc3658-cases.json

Workbook rows: inputs (C, total bolt area, interpolated Sy) and the allowable moment are the workbook's own
cached values (Scratch (2) = operating 50 C, Scratch (2a) = design 60 C, Scratch = NC-3658.3 sheet).
TRN-001 rows: owner's Drive workbook TRN-001_NC3658_Kellogg_SourceData_Benchmarks_Rev1.xlsx, sheet
02_NC3658_BENCHMARK, values as displayed (3 decimals).
Published rows: pipingtoolset.com, Bolted Flange External Loads guide, NC-3658.3 worked example (NPS 6 Class 300).
"""
import json
import sys

import openpyxl

IN2_TO_MM2 = 645.16


def ithaca_rows(path):
    wb = openpyxl.load_workbook(path, data_only=True)
    rows = []
    for sheet, case_id, label in (
        ('Scratch (2)', 'ITHACA_D15C_NPS3_CL1500_OPERATING_50C', 'Spec D15C, NPS 3 Class 1500, A350 LF2, operating 50 °C'),
        ('Scratch (2a)', 'ITHACA_D15C_NPS3_CL1500_DESIGN_60C', 'Spec D15C, NPS 3 Class 1500, A350 LF2, design 60 °C'),
        ('Scratch', 'ITHACA_S25B_NPS12_CL2500_200C', 'Spec S25B, NPS 12 Class 2500, A182 F53, 200 °C (Sy/250 capped at 1)'),
    ):
        ws = wb[sheet]
        rows.append({
            'id': case_id,
            'label': label,
            'source': 'ithaca',
            'workbookSheet': sheet,
            'workbook': {
                'spec': ws['B3'].value, 'nps': ws['B2'].value, 'rating': ws['B7'].value, 'material': ws['B6'].value,
                'temperatureC': ws['B4'].value, 'boltCount': ws['B12'].value, 'boltDiameterIn': ws['B13'].value,
                'boltRootAreaMm2': ws['B15'].value, 'yieldRatioUsed': ws['B31'].value,
            },
            'inputs': {
                'constantsBasis': 'SI_EDITION',
                'momentCategory': 'SUSTAINED_MFS',
                'boltCircleDiameter': ws['B11'].value,
                'totalBoltRootArea': ws['B16'].value,
                'flangeYieldStrength': ws['B28'].value,
                'boltingAllowableAt38C': 172.4,
                'ratedPressure': 1,
                'designPressure': 0,
                'bendingMoment': 0,
                'torsionalMoment': 0,
            },
            'inputNotes': 'Bolting allowable (172.4 MPa, B7 per public sources), rated and design pressure and zero moments are not in the workbook; they are entered only so the calc runs. The case checks the allowable moment.',
            'expected': {'allowableMoment_Nm': ws['B34'].value, 'yieldRatio': ws['B31'].value},
        })
    summary = wb['Flange Leakage']['L53'].value
    return rows, summary


def trn_rows():
    common = {
        'constantsBasis': 'SI_EDITION', 'momentCategory': 'SUSTAINED_MFS',
        'boltCircleDiameter': 200, 'boltCount': 8, 'boltRootArea': 0.302, 'flangeYieldStrength': 250,
        'boltingAllowableAt38C': 172.4, 'ratedPressure': 5.11, 'designPressure': 2, 'flangeAxis': 'X',
    }
    units = {'boltRootArea': 'in2'}

    def row(case_id, label, mx, my, mz, expected):
        inputs = dict(common)
        for key, value in (('momentX', mx), ('momentY', my), ('momentZ', mz)):
            if value is not None:
                inputs[key] = value
        return {'id': case_id, 'label': label, 'source': 'trn001', 'inputs': inputs, 'inputUnits': {**units, 'momentX': 'kN*m', 'momentY': 'kN*m', 'momentZ': 'kN*m'}, 'expected': expected}

    return [
        row('TRN001_N01_BENDING_5KNM', 'N01: 5 kN·m bending, pass', 0, 5, 0,
            {'allowableMoment_kNm': 6.765, 'equivalentStress_MPa': 184.780, 'utilization': 0.739, 'pass': True}),
        row('TRN001_N02_BENDING_7KNM', 'N02: 7 kN·m bending, fail', 0, 7, 0,
            {'allowableMoment_kNm': 6.765, 'equivalentStress_MPa': 258.693, 'utilization': 1.035, 'pass': False}),
        row('TRN001_N03_TORSION_8KNM', 'N03: 8 kN·m torsion (Mx about the flange axis), fail', 8, 0, 0,
            {'allowableMoment_kNm': 6.765, 'equivalentStress_MPa': 295.649, 'utilization': 1.183, 'pass': False, 'governingComponent': 'TORSION'}),
        row('TRN001_N04_MISSING_MZ', 'N04: Mz missing, must be refused (missing is not zero)', 0, 5, None,
            {'refusalCode': 'INPUT_REQUIRED'}),
    ]


def published_rows():
    common = {
        'constantsBasis': 'US_CUSTOMARY', 'momentCategory': 'SUSTAINED_MFS',
        'boltCircleDiameter': 10.62, 'boltCount': 12, 'boltRootArea': 0.302,
        'boltingAllowableAt38C': 25000, 'ratedPressure': 635, 'designPressure': 450,
        'bendingMoment': 24000, 'torsionalMoment': 0,
    }
    units = {
        'boltCircleDiameter': 'in', 'boltRootArea': 'in2', 'flangeYieldStrength': 'psi', 'boltingAllowableAt38C': 'psi',
        'ratedPressure': 'psig', 'designPressure': 'psig', 'bendingMoment': 'lbf*in', 'torsionalMoment': 'lbf*in',
    }
    return [
        {'id': 'PIPINGTOOLSET_NPS6_CL300_RATIO_1', 'label': 'NPS 6 Class 300, 12 × 3/4 in bolts, Sy/36,000 = 1', 'source': 'pipingtoolset',
         'inputs': {**common, 'flangeYieldStrength': 36000}, 'inputUnits': units,
         'expected': {'allowableMoment_inlb': 120272, 'totalBoltRootArea_in2': 3.624, 'pass': True}},
        {'id': 'PIPINGTOOLSET_NPS6_CL300_RATIO_0_5', 'label': 'Same joint, Sy/36,000 = 0.5', 'source': 'pipingtoolset',
         'inputs': {**common, 'flangeYieldStrength': 18000}, 'inputUnits': units,
         'expected': {'allowableMoment_inlb': 60136, 'pass': True}},
    ]


def main():
    ithaca, summary = ithaca_rows(sys.argv[1])
    fixture = {
        'calculationId': 'FLANGE.LEAKAGE.CHECK',
        'description': 'NC-3658.3 flanged-joint moment benchmarks. See converters/engineering-calculations/flange/NC3658_3_BASIS.md.',
        'ithacaSummaryCell': {'cell': "'Flange Leakage'!L53", 'meaning': 'MIN of operating and design allowable (N·m)', 'value': summary},
        'cases': ithaca + trn_rows() + published_rows(),
    }
    with open(sys.argv[2], 'w', encoding='utf-8') as handle:
        json.dump(fixture, handle, indent=2, ensure_ascii=False)
        handle.write('\n')


if __name__ == '__main__':
    main()
