# Regenerates the workbook part of tests/fixtures/external-pressure-ug28-cases.json from CRF-4-1
# 'Extended calc2/External Pressure Calculation to ASME VIII Div1.xls' (sheet EXTERNAL PRESSURE CALCULATION).
# Reads the 13 filled pipe-size columns as saved, then writes thick-wall and elastic (B = 0) variants into a copy
# and lets LibreOffice headless recalculate them with the workbook's own formulas.
# Usage: python3 -I scripts/external-pressure-ug28-workbook-fixture.py <workbook.xls> <outdir> <out.json>
import json, os, subprocess, sys
import openpyxl

src, outdir, outjson = sys.argv[1], sys.argv[2], sys.argv[3]
SHEET = 'EXTERNAL PRESSURE CALCULATION'
COLS = ['K', 'N', 'Q', 'T', 'W', 'Z', 'AC', 'AF', 'AI', 'AL', 'AO', 'AR', 'AU']
PSI_TO_MPA = 0.0068947572931683625
# Variants: (id, column, {cell row: value}) written into a copy, then recalculated.
VARIANTS = [
    ('XXS_2in_thick_wall', 'K', {24: 11.07}),
    ('XXS_3in_thick_wall', 'N', {24: 15.24}),
    ('XXS_4in_thick_wall_Pa2_governs', 'Q', {24: 17.12}),
    ('elastic_B0_8in', 'W', {39: 0}),
    ('elastic_B0_24in', 'AR', {39: 0}),
]
GLOBAL_VARIANT = {'XXS_4in_thick_wall_Pa2_governs': {'S13': 40.0}}


def convert(path, fmt='xlsx'):
    subprocess.run(['soffice', '--headless', '--convert-to', fmt, '--outdir', outdir, path], check=True, capture_output=True)
    return os.path.join(outdir, os.path.splitext(os.path.basename(path))[0] + '.' + fmt)


def column(ws, c):
    v = lambda r: ws[f'{c}{r}'].value
    return {'NPS': v(21), 'schedule': v(22), 'Do_mm': v(23), 'T_nominal_mm': v(24), 'mill_tol_pct': v(25), 'c_mm': v(26) or 0,
            't_mm': v(27), 'L_mm': v(29), 'Do_t': v(31), 'L_Do': v(32), 'A': v(35), 'B_psi': v(39), 'Pa_bar': v(42)}


def material(ws):
    return {'Sy_MPa': ws['S13'].value, 'Sh_MPa': ws['S14'].value, 'E_MPa': ws['S15'].value, 'T_C': ws['S16'].value, 'S_MPa': ws['AK17'].value}


def case(case_id, origin, col, mat):
    b_elastic = col['B_psi'] == 0
    inputs = {
        'outsideDiameter': col['Do_mm'], 'nominalThickness': col['T_nominal_mm'], 'millTolerancePercent': col['mill_tol_pct'],
        'corrosionAllowance': col['c_mm'], 'unsupportedLength': col['L_mm'], 'elasticModulus': mat['E_MPa'],
        'allowableStress': mat['Sh_MPa'], 'yieldStress': mat['Sy_MPa'],
        'factorAMethod': 'ENTERED_FIG_G', 'factorA': col['A'],
        'factorBMethod': 'ELASTIC_LEFT_OF_MATERIAL_LINE' if b_elastic else 'ENTERED_MATERIAL_CHART',
        'designExternalPressure': 0.1,
    }
    if not b_elastic:
        inputs['factorB'] = col['B_psi'] * PSI_TO_MPA
    return {'id': case_id, 'source': origin, 'workbookColumn': col, 'material': mat, 'inputs': inputs,
            'expected': {'Pa_bar': col['Pa_bar'], 'Do_t': col['Do_t'], 'L_Do': col['L_Do'], 't_mm': col['t_mm']}}


def main():
    os.makedirs(outdir, exist_ok=True)
    base = convert(src)
    ws = openpyxl.load_workbook(base, data_only=True)[SHEET]
    mat = material(ws)
    cases = [case(f'WB_NPS{ws[f"{c}21"].value}_{c}', 'WORKBOOK_AS_SAVED', column(ws, c), mat) for c in COLS]
    for vid, c, cells in VARIANTS:
        wb = openpyxl.load_workbook(base)
        sheet = wb[SHEET]
        for row, value in cells.items():
            sheet[f'{c}{row}'] = value
        for ref, value in GLOBAL_VARIANT.get(vid, {}).items():
            sheet[ref] = value
        path = os.path.join(outdir, f'{vid}.xlsx')
        wb.save(path)
        recalc_dir = os.path.join(outdir, 'recalc')
        os.makedirs(recalc_dir, exist_ok=True)
        subprocess.run(['soffice', '--headless', '--convert-to', 'xlsx', '--outdir', recalc_dir, path], check=True, capture_output=True)
        rs = openpyxl.load_workbook(os.path.join(recalc_dir, f'{vid}.xlsx'), data_only=True)[SHEET]
        cases.append(case(f'WB_{vid}', 'WORKBOOK_RECALCULATED', column(rs, c), material(rs)))
    json.dump(cases, open(outjson, 'w'), indent=1)
    print(len(cases))


main()
