#!/usr/bin/env python3
"""Builds the sourced fluid property tables behind the calc-page fluid picker (roadmap R9.2):
  converters/engineering-calculations/catalog/fluid-liquid-data.js  density, viscosity, speed of sound
  converters/engineering-calculations/catalog/fluid-gas-data.js     cp/cv, molecular weight, viscosity

Source: CoolProp (Bell, Wronski, Quoilin and Lemort, Ind. Eng. Chem. Res. 2014, 53(6), 2498-2508,
doi:10.1021/ie4033999). Each fluid uses its reference equation of state (water: IAPWS-95, Wagner and Pruss 2002)
and its own viscosity correlation; both keys are written next to the fluid. Run with the version named in the output:
    python3 -m pip install CoolProp==8.1.0 && python3 scripts/data/build-fluid-property-table.py
The app reads only the generated tables; it does not depend on CoolProp at run time.

Pressure basis
  liquids: 101.325 kPa absolute, or the saturation pressure at temperatures where that is higher.
  gases:   101.325 kPa absolute, from just above the boiling point at that pressure.
"""
import math
import sys
from pathlib import Path

import CoolProp
import CoolProp.CoolProp as CP

P_ATM = 101325.0
T0 = 273.15
LIQUID = {'step': 5, 'floor': -50, 'ceil': 300, 'reduced': 0.93}
GAS = {'step': 10, 'floor': -150, 'ceil': 600}
OUT = Path('converters/engineering-calculations/catalog')

LIQUIDS = [  # (key, CoolProp name, label)
    ('WATER', 'Water', 'Water'),
    ('METHANOL', 'Methanol', 'Methanol'),
    ('ETHANOL', 'Ethanol', 'Ethanol'),
    ('ACETONE', 'Acetone', 'Acetone'),
    ('ETHANE', 'Ethane', 'Ethane'),
    ('PROPANE', 'n-Propane', 'Propane'),
    ('PROPYLENE', 'Propylene', 'Propylene'),
    ('N_BUTANE', 'n-Butane', 'n-Butane'),
    ('ISOBUTANE', 'IsoButane', 'Isobutane'),
    ('N_PENTANE', 'n-Pentane', 'n-Pentane'),
    ('ISOPENTANE', 'Isopentane', 'Isopentane'),
    ('N_HEXANE', 'n-Hexane', 'n-Hexane'),
    ('CYCLOHEXANE', 'CycloHexane', 'Cyclohexane'),
    ('N_HEPTANE', 'n-Heptane', 'n-Heptane'),
    ('N_OCTANE', 'n-Octane', 'n-Octane'),
    ('N_NONANE', 'n-Nonane', 'n-Nonane'),
    ('N_DECANE', 'n-Decane', 'n-Decane'),
    ('N_DODECANE', 'n-Dodecane', 'n-Dodecane'),
    ('BENZENE', 'Benzene', 'Benzene'),
    ('TOLUENE', 'Toluene', 'Toluene'),
    ('ETHYLBENZENE', 'EthylBenzene', 'Ethylbenzene'),
    ('O_XYLENE', 'o-Xylene', 'o-Xylene'),
    ('M_XYLENE', 'm-Xylene', 'm-Xylene'),
    ('P_XYLENE', 'p-Xylene', 'p-Xylene'),
    ('AMMONIA', 'Ammonia', 'Ammonia'),
    ('CARBON_DIOXIDE', 'CarbonDioxide', 'Carbon dioxide'),
    ('HYDROGEN_SULFIDE', 'HydrogenSulfide', 'Hydrogen sulfide'),
    ('SULFUR_DIOXIDE', 'SulfurDioxide', 'Sulfur dioxide'),
]
GASES = [
    ('AIR', 'Air', 'Air (dry)'),
    ('NITROGEN', 'Nitrogen', 'Nitrogen'),
    ('OXYGEN', 'Oxygen', 'Oxygen'),
    ('ARGON', 'Argon', 'Argon'),
    ('HYDROGEN', 'Hydrogen', 'Hydrogen'),
    ('HELIUM', 'Helium', 'Helium'),
    ('STEAM', 'Water', 'Steam'),
    ('CARBON_DIOXIDE', 'CarbonDioxide', 'Carbon dioxide'),
    ('CARBON_MONOXIDE', 'CarbonMonoxide', 'Carbon monoxide'),
    ('METHANE', 'Methane', 'Methane'),
    ('ETHANE', 'Ethane', 'Ethane'),
    ('ETHYLENE', 'Ethylene', 'Ethylene'),
    ('PROPANE', 'n-Propane', 'Propane'),
    ('PROPYLENE', 'Propylene', 'Propylene'),
    ('N_BUTANE', 'n-Butane', 'n-Butane'),
    ('ISOBUTANE', 'IsoButane', 'Isobutane'),
    ('AMMONIA', 'Ammonia', 'Ammonia'),
    ('HYDROGEN_SULFIDE', 'HydrogenSulfide', 'Hydrogen sulfide'),
    ('SULFUR_DIOXIDE', 'SulfurDioxide', 'Sulfur dioxide'),
]

# Liquid viscosities left out because CoolProp differs by more than 5 % from two published sources (Perry's
# Handbook 8th ed. Table 2-313 and the VDI Heat Atlas 2010 D3.1 saturation tables), saturated liquid:
# n-pentane 17 to 38 % low, isopentane 3 to 21 % low, propylene 33 % high to 13 % low.
WITHHELD_LIQUID_VISCOSITY = {'n-Pentane', 'Isopentane', 'Propylene'}


def viscosity_key(name, phase):
    if phase == 'liquid' and name in WITHHELD_LIQUID_VISCOSITY:
        return None
    return CP.get_fluid_param_string(name, 'BibTeX-VISCOSITY') or None


def liquid_state(name, t_c):
    t = t_c + T0
    if CP.PropsSI('P', 'T', t, 'Q', 0, name) >= P_ATM:
        return ('T', t, 'Q', 0, name)
    return ('T', t, 'P|liquid', P_ATM, name)


def liquid_point(name, t_c, with_viscosity):
    state = liquid_state(name, t_c)
    return {
        'densityKgM3': CP.PropsSI('D', *state),
        'speedOfSoundMS': CP.PropsSI('A', *state),
        'viscosityPaS': CP.PropsSI('V', *state) if with_viscosity else None,
    }


def gas_point(name, t_c, with_viscosity):
    state = ('T', t_c + T0, 'P|gas', P_ATM, name)
    return {
        'k': CP.PropsSI('C', *state) / CP.PropsSI('O', *state),
        'viscosityPaS': CP.PropsSI('V', *state) if with_viscosity else None,
    }


def grid(t_min, t_max, step):
    inner = range(math.floor(t_min / step) * step, t_max + 1, step)
    return sorted({t_min, *[t for t in inner if t_min < t < t_max], t_max})


def interpolate(prop, t_c, t_a, t_b, a, b):
    """The app's rule: ln(viscosity) linear in 1/T, every other property linear in T."""
    if prop == 'viscosityPaS':
        x = [1 / (t + T0) for t in (t_a, t_b, t_c)]
        return math.exp(math.log(a) + (math.log(b) - math.log(a)) * (x[2] - x[0]) / (x[1] - x[0]))
    return a + (b - a) * (t_c - t_a) / (t_b - t_a)


def build_row(fluid, temps, point, phase):
    key, name, label = fluid
    visc = viscosity_key(name, phase)
    points = [point(name, t, visc is not None) for t in temps]
    worst = 0.0
    for i in range(len(temps) - 1):
        mid = (temps[i] + temps[i + 1]) / 2
        exact = point(name, mid, visc is not None)
        for prop, value in exact.items():
            if value is not None:
                est = interpolate(prop, mid, temps[i], temps[i + 1], points[i][prop], points[i + 1][prop])
                worst = max(worst, abs(est / value - 1))
    return {
        'key': key, 'label': label, 'coolPropName': name, 'viscosityKey': visc, 'worst': worst, 'temps': temps,
        'eos': CP.get_fluid_param_string(name, 'BibTeX-EOS').split(',')[0], 'points': points,
    }


def liquid_row(fluid):
    name = fluid[1]
    t_min = max(LIQUID['floor'], math.ceil(CP.PropsSI('Ttriple', name) - T0))
    t_top = min(LIQUID['reduced'] * CP.PropsSI('Tcrit', name), CP.PropsSI('Tmax', name)) - T0
    row = build_row(fluid, grid(t_min, min(LIQUID['ceil'], math.floor(t_top)), LIQUID['step']), liquid_point, 'liquid')
    if CP.PropsSI('P', 'T', row['temps'][-1] + T0, 'Q', 0, name) < P_ATM:
        row['saturatedAboveC'] = None
    elif CP.PropsSI('P', 'T', row['temps'][0] + T0, 'Q', 0, name) >= P_ATM:
        row['saturatedAboveC'] = row['temps'][0]
    else:
        row['saturatedAboveC'] = round(CP.PropsSI('T', 'P', P_ATM, 'Q', 0, name) - T0, 2)
    return row


def gas_row(fluid):
    name = fluid[1]
    try:
        t_dew = CP.PropsSI('T', 'P', P_ATM, 'Q', 1, name) - T0
    except ValueError:  # CO2 sublimes at 1 atm; its table starts at the triple point
        t_dew = -math.inf
    t_low = max(GAS['floor'], t_dew + 0.5, CP.PropsSI('Ttriple', name) - T0)
    t_high = min(GAS['ceil'], math.floor(CP.PropsSI('Tmax', name) - T0))
    row = build_row(fluid, grid(math.ceil(t_low), t_high, GAS['step']), gas_point, 'gas')
    row['molecularWeight'] = float(f"{CP.PropsSI('M', name) * 1000:.7g}")
    return row


def js_list(values, digits=6):
    return 'null' if values[0] is None else '[' + ', '.join(repr(float(f'{v:.{digits}g}')) for v in values) + ']'


def js_row(row, props):
    head = f"    key: '{row['key']}', label: '{row['label']}', coolPropName: '{row['coolPropName']}', eos: '{row['eos']}',"
    visc = 'null' if row['viscosityKey'] is None else f"'{row['viscosityKey']}'"
    extra = f"molecularWeight: {row['molecularWeight']}" if 'molecularWeight' in row else f"saturatedAboveC: {'null' if row['saturatedAboveC'] is None else row['saturatedAboveC']}"
    lines = ['  {', head, f'    viscosityKey: {visc}, {extra},', f"    tC: [{', '.join(str(t) for t in row['temps'])}],"]
    lines += [f"    {prop}: {js_list([p[prop] for p in row['points']])}," for prop in props]
    return lines + ['  },']


def write_module(path, prefix, rows, props, basis, what):
    worst = max(rows, key=lambda r: r['worst'])
    version = CoolProp.__version__
    lines = [
        '// GENERATED by scripts/data/build-fluid-property-table.py. Do not edit by hand.',
        f'// {what} from CoolProp {version} (Bell et al., Ind. Eng. Chem. Res. 2014, 53(6),',
        '// 2498-2508, doi:10.1021/ie4033999), each fluid on its reference equation of state (eos).',
        f'// Pressure basis: {basis}.',
        '// Values to 6 significant figures. Between points: ln(viscosity) linear in 1/T, the rest linear in T;',
        f"// worst midpoint error {worst['worst']:.1e} (relative, {worst['label']}).",
        f"export const {prefix}_SOURCE = Object.freeze({{",
        f"  library: 'CoolProp {version}',",
        "  reference: 'Bell, Wronski, Quoilin, Lemort, Ind. Eng. Chem. Res. 2014, 53(6), 2498-2508',",
        "  doi: '10.1021/ie4033999',",
        f"  pressureBasis: '{basis}',",
        f"  worstInterpolationError: {worst['worst']:.2e},",
        '});',
        f'export const {prefix}_ROWS = Object.freeze([',
    ]
    for row in rows:
        lines += js_row(row, props)
    lines.append('].map((row) => Object.freeze(row)));')
    path.write_text('\n'.join(lines) + '\n', encoding='utf-8')
    print(f"{path}: {len(rows)} fluids, {len(lines)} lines, worst interpolation error {worst['worst']:.2e} ({worst['label']})")


def main(out_dir):
    liquids = [liquid_row(f) for f in LIQUIDS]
    gases = [gas_row(f) for f in GASES]
    write_module(out_dir / 'fluid-liquid-data.js', 'FLUID_LIQUID', liquids, ['densityKgM3', 'speedOfSoundMS', 'viscosityPaS'],
                 '101.325 kPa absolute, or saturation pressure where that is higher', 'Liquid density, speed of sound and dynamic viscosity')
    write_module(out_dir / 'fluid-gas-data.js', 'FLUID_GAS', gases, ['k', 'viscosityPaS'],
                 '101.325 kPa absolute', 'Gas cp/cv, molecular weight and dynamic viscosity')
    for row in liquids + gases:
        print(f"  {row['label']:18} {row['temps'][0]:5} to {row['temps'][-1]:4} degC  worst {row['worst']:.1e}")


if __name__ == '__main__':
    main(Path(sys.argv[1]) if len(sys.argv) > 1 else OUT)
