# Assembles tests/fixtures/external-pressure-ug28-cases.json: workbook cases from scripts/external-pressure-ug28-workbook-fixture.py
# plus public worked cases and Factor A references transcribed from the pages listed under sources.
# Usage: python3 -I scripts/external-pressure-ug28-fixture-assemble.py <wb-cases.json> tests/fixtures/external-pressure-ug28-cases.json
import json, sys
wb = json.load(open(sys.argv[1]))
IN, PSI = 25.4, 0.0068947572931683625
def usc(cid, src, Do, t, L, A, B, Pa, note=''):
    return {'id': cid, 'source': src, 'usc': {'Do_in': Do, 't_in': t, 'L_in': L, 'A': A, 'B_psi': B, 'Pa_psi': Pa}, 'note': note,
      'inputs': {'outsideDiameter': Do*IN, 'nominalThickness': t*IN, 'millTolerancePercent': 0, 'corrosionAllowance': 0,
        'unsupportedLength': L*IN, 'factorAMethod': 'ENTERED_FIG_G', 'factorA': A, 'factorBMethod': 'ENTERED_MATERIAL_CHART',
        'factorB': B*PSI, 'designExternalPressure': 14.7*PSI},
      'expected': {'Pa_psi': Pa}}
LIGO = 'LIGO_PSI_COMPRESS_1996'
PVENG = 'PVENG_2010'
SLIDES = 'API_PREP_SLIDES'
ENGTIPS = 'ENG_TIPS_TABLE_G'
worked = [
 usc('LIGO_B5_corroded', LIGO, 31, 0.14461, 71, 0.000181, 2382.1, 14.8162, 'Spool B-5 V049-1-057, corroded at 400 F, chart HA-3. L from L/Do = 2.2903.'),
 usc('LIGO_B5_MAEP', LIGO, 31, 0.25, 71, 0.000404, 4791.6, 51.5226, 'Spool B-5 maximum allowable external pressure, HA-3 at 400 F.'),
 usc('LIGO_B6_corroded', LIGO, 48.75, 0.15297, 43.375, 0.000268, 3540.3, 14.8119, 'Spool B-6 V049-1-058 (B-7 identical), HA-3 at 400 F.'),
 usc('LIGO_B6_MAEP', LIGO, 48.75, 0.25, 43.375, 0.000559, 5073.4, 34.6899, 'Spool B-6 maximum allowable external pressure, HA-3 at 400 F.'),
 usc('SLIDES_EX2_SA515_70', SLIDES, 40, 1.25, 70, 0.0045, 13000, 541.66, 'SA-515-70 at 500 F, CS-2 chart read by hand.'),
 usc('SLIDES_EX3_QUIZ', SLIDES, 54, 1.123, 98, 0.0022, 15000, 416.66, 'CS-2 at 300 F, chart read by hand; slide rounds Do/t to 48.'),
]
def aref(cid, src, DoT, LDo, A, kind, note=''):
    return {'id': cid, 'source': src, 'Do_t': DoT, 'L_Do': LDo, 'A': A, 'kind': kind, 'note': note}
arefs = [
 aref('ENGTIPS_DoT60_L50', ENGTIPS, 60, 50, 0.000306, 'TABLE_G_VALUE', 'Table G value quoted in the thread.'),
 aref('ENGTIPS_DoT80_L50', ENGTIPS, 80, 50, 0.000172, 'TABLE_G_VALUE', 'Table G value quoted in the thread.'),
 aref('LIGO_B5_corroded', LIGO, 214.3697, 2.2903, 0.000181, 'TABLE_G_INTERPOLATED_BY_COMPRESS'),
 aref('LIGO_B5_MAEP', LIGO, 124, 2.2903, 0.000404, 'TABLE_G_INTERPOLATED_BY_COMPRESS'),
 aref('LIGO_B6_corroded', LIGO, 318.6899, 0.8897, 0.000268, 'TABLE_G_INTERPOLATED_BY_COMPRESS'),
 aref('LIGO_B6_MAEP', LIGO, 195, 0.8897, 0.000559, 'TABLE_G_INTERPOLATED_BY_COMPRESS'),
 aref('PVENG_p5', PVENG, 213.333, 2.485, 0.0001743, 'TABLE_G_LOG_INTERPOLATED'),
 aref('PVENG_p10', PVENG, 284.024, 1.242, 0.0002332, 'TABLE_G_LOG_INTERPOLATED'),
 aref('PVENG_p15', PVENG, 298.137, 0.5, 0.0005546, 'TABLE_G_LOG_INTERPOLATED'),
 aref('PVENG_p23', PVENG, 503.145, 0.073, 0.0023854, 'TABLE_G_LOG_INTERPOLATED', 'Half-pipe jacket, L/Do near the bottom of Fig. G.'),
 aref('PVENG_p33', PVENG, 360, 0.688, 0.0002938, 'TABLE_G_LOG_INTERPOLATED'),
 aref('PVENG_p38', PVENG, 311.688, 0.961, 0.0002537, 'TABLE_G_LOG_INTERPOLATED'),
 aref('SLIDES_EX1', SLIDES, 20, 12, 0.0028, 'HAND_CHART_READ', 'Slide reads Do/t 18.8 as 20.'),
 aref('SLIDES_EX2', SLIDES, 32, 1.75, 0.0045, 'HAND_CHART_READ'),
 aref('SLIDES_EX3', SLIDES, 48.08, 1.81, 0.0022, 'HAND_CHART_READ'),
]
doc = {
 'sources': {
  'WORKBOOK': 'reallakshman19/CRF-4-1 (public): Extended calc2/External Pressure Calculation to ASME VIII Div1.xls, sheet EXTERNAL PRESSURE CALCULATION (AMEC, UG-28 July 2001). Generator: scripts/external-pressure-ug28-workbook-fixture.py.',
  LIGO: 'LIGO Vacuum Equipment Final Design Report Vol II Att. 3 Structural Calculations, Process Systems International, 1996, COMPRESS 5.x output: https://dcc-llo.ligo.org/public/0048/C960964/000/C960964-00-V%20%28Att.3%29.pdf',
  PVENG: 'Pressure Vessel Engineering Ltd, External-Pressure-Calculations (ASME VIII-1 2007 A09), 2010, SA-240 304 HA-1 at 150 F: https://www.slideshare.net/IOANNISTZOURALAS1/externalpressurecalculationspdf',
  SLIDES: 'API preparatory class slides, UG-28 examples: https://www.slideshare.net/ssuser3f7c9c/external-pressure-calcppt',
  ENGTIPS: 'Eng-Tips thread "Factor A in ASME Section II" (Table G values at L/Do = 50): https://eng-tips.com/threads/factor-a-in-asme-section-ii-thk-for-external-pressure.500481',
 },
 'units': 'inputs in mm, MPa (canonical units of the registry); USC originals kept beside them. psi to MPa = 0.0068947572931683625.',
 'workbookNotes': [
  'Workbook B is in psi. Its Do/t >= 10 branch divides by 14.5 (not 14.5038), so Pa differs from exact unit conversion by 0.026 %.',
  'Workbook Factor A values were read by hand and are 0.46 to 0.67 times the Table G long-cylinder value 1.1/(Do/t)² for NPS 2 to 24 and 1.14 times for NPS 42; the workbook case is reproduced with its own A and B.',
  'designExternalPressure 0.1 MPa (1 bar) is a test value; the workbook has no design pressure.',
 ],
 'factorAAcceptanceBand': 0.10,
 'factorAAcceptanceNote': 'Equation A must be within 10 % of every public Table G / chart reference. Band fixed before comparison: it is the reading and interpolation precision of the log-log chart.',
 'workbookCases': wb,
 'publicWorkedCases': worked,
 'factorAReferences': arefs,
}
json.dump(doc, open(sys.argv[2], 'w'), indent=1)
