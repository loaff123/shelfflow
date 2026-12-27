"""Exhaustively check small ShelfFlow jobs. Run python3 -I -B reference.py."""

import json
import subprocess
from collections import Counter
from itertools import combinations_with_replacement
from pathlib import Path
from random import Random

SEED = 20261227
CASES = 2048
NODE = """
import { readFileSync } from 'node:fs';
import { solve, releaseNeeded } from './solve.mjs';
const cases = JSON.parse(readFileSync(0, 'utf8'));
const answers = cases.map(([job, months]) => {
  try { return {...solve(job, months), releaseMM:releaseNeeded(job,months)}; }
  catch (error) { return {error: String(error)}; }
});
process.stdout.write(JSON.stringify(answers));
"""


def job_for(runs, limits, months, extra):
    shelves = []
    for i, limit in enumerate(limits):
        occupied = sum(r['mm'] for r in runs if r['home'] == i)
        width = max(occupied, limit, 1) + extra
        shelves.append(dict(id=f'S{i+1}', width=width, limit=limit))
    return dict(shelves=shelves, runs=runs), months


def generate():
    # Equal optima, then a strict distance tiebreak. Either optimal layout is valid.
    for limits in ([10, 0, 10], [0, 0, 10, 10]):
        yield job_for([dict(id='R1', home=1, mm=10, annual=0)], limits, 0, 0)
    random = Random(SEED)
    for k in range(CASES - 2):
        s = random.randint(1, 5)
        n = random.randint(1, 8)
        months = random.choice([0, 1, 11, 12, 13, 239, 240, random.randint(0, 240)])
        homes = sorted(random.randrange(s) for _ in range(n))
        runs = [
            dict(id=f'R{i+1}', home=h, mm=random.randint(1, 40),
                 annual=0 if k % 5 == 0 else random.choice([0, 1, 3, 7, 12, 24]))
            for i, h in enumerate(homes)
        ]
        # Size some targets around a known partition. Perturb others above or
        # below its requirements, allowing entirely different partitions to win.
        target = homes if k % 7 == 0 else sorted(random.randrange(s) for _ in runs)
        need = [0] * s
        for run, shelf in zip(runs, target):
            need[shelf] += 12 * run['mm'] + months * run['annual']
        delta = [0, -1, 1, -12, 25, 0][k % 6]
        limits = [max(0, (x + 11) // 12 + delta) for x in need]
        if k % 6 == 5:
            limits = [random.randint(0, 120) for _ in limits]
        yield job_for(runs, limits, months, random.choice([0, 0, 5, 50]))


def enumerate_layouts(job, months, counts):
    """Find each partition's horizon analytically, with no solver calls."""
    shelves, runs = job['shelves'], job['runs']
    horizon, best, winners = -1, None, set()
    distances = set()
    release = None
    for dest in combinations_with_replacement(range(len(shelves)), len(runs)):
        counts['layoutsEnumerated'] += 1
        spare = [row['limit'] for row in shelves]
        growth = [0] * len(shelves)
        moved = distance = 0
        for row, target in zip(runs, dest):
            spare[target] -= row['mm']
            growth[target] += row['annual']
            hops = abs(row['home'] - target)
            if hops:
                moved += row['mm']
                distance += hops * row['mm']
        deficits = [max(0, (g * months + 11) // 12 - a)
                    for g, a in zip(growth, spare)]
        if all(d == 0 or (s['limit'] and d <= s['width'] - s['limit'])
               for d, s in zip(deficits, shelves)):
            release = max(deficits) if release is None else min(release, max(deficits))
        if min(spare) < 0:
            continue
        last = min([240] + [12 * a // b for a, b in zip(spare, growth) if b])
        horizon = max(horizon, last)
        if last < months:
            continue
        if best is None or moved < best[0]:
            distances.clear()
        if best is None or moved <= best[0]:
            distances.add(distance)
        score = moved, distance
        if best is None or score < best:
            best = score
            winners.clear()
        if score == best:
            winners.add(dest)
    if len(distances) > 1:
        counts['distanceDecisive'] += 1
    if len(winners) > 1:
        counts['multipleOptima'] += 1
    return horizon, best, winners, release


def check(condition, message):
    if not condition:
        raise ValueError(message)


def replay(job, answer, counts):
    runs, shelves = job['runs'], job['shelves']
    physical = [r['home'] for r in runs]
    dest = answer['dest']
    check(type(answer['moves']) is list, 'moves must be an array')
    for step, move in enumerate(answer['moves']):
        src, dst, start, end = (move[key] for key in ('from', 'to', 'start', 'end'))
        check(all(type(x) is int for x in (src, dst, start, end)), f'move {step} indices')
        check(0 <= start < end <= len(runs) and src != dst, f'move {step} range')
        for i in range(start, end):
            check(physical[i] == runs[i]['home'] == src and dst == dest[i],
                  f'move {step} does not transfer run {i} directly')
            physical[i] = dst
        load = sum(r['mm'] for r, here in zip(runs, physical) if here == dst)
        check(load <= shelves[dst]['width'], f'move {step} overfills shelf {dst}')
        check(physical == sorted(physical), f'move {step} breaks run order')
        amount = sum(r['mm'] for r in runs[start:end])
        check(move['mm'] == amount, f'move {step} wrong amount')
        check(move['freeAfter'] == shelves[dst]['width'] - load, f'move {step} wrong free space')
        counts['transfersReplayed'] += 1
    check(physical == dest, 'replayed locations differ from reported destinations')


def verify(case, answer, counts):
    job, months = case
    horizon, best, winners, release = enumerate_layouts(job, months, counts)
    check(answer['releaseMM'] == release, 'wrong relaxation')
    if release:
        counts['recoverableByRelaxing'] += 1
    check(answer['feasible'] is bool(winners), 'wrong feasibility')
    check(type(answer['maxMonths']) is int and answer['maxMonths'] == horizon,
          f'expected maxMonths {horizon}')
    if horizon < 0:
        counts['infeasibleAtZero'] += 1
    elif horizon == 240:
        counts['feasibleThroughCap'] += 1
    else:
        counts['finiteHorizonBelowCap'] += 1
    if not winners:
        counts['infeasible'] += 1
        return
    counts['feasible'] += 1
    score = answer['moved'], answer['distance']
    check(all(type(x) is int for x in score) and score == best, f'expected score {best}')
    dest = answer['dest']
    check(type(dest) is list and all(type(x) is int for x in dest)
          and tuple(dest) in winners, 'destination is not an optimal layout')
    life = []
    for j, shelf in enumerate(job['shelves']):
        occupants = [r for r, d in zip(job['runs'], dest) if d == j]
        spare = shelf['limit'] - sum(r['mm'] for r in occupants)
        annual = sum(r['annual'] for r in occupants)
        life.append(min(240, 12 * spare // annual) if annual else 240)
    check(answer['layoutMonths'] == min(life), 'wrong layout horizon')
    check(answer['tight'] == [i for i, x in enumerate(life) if x == min(life) < 240],
          'wrong first shelves to exceed limit')
    replay(job, answer, counts)
    if best[0] == 0:
        counts['alreadyFits'] += 1


def main():
    cases = list(generate())
    result = subprocess.run(
        ['node', '--input-type=module', '-e', NODE], cwd=Path(__file__).parent,
        input=json.dumps(cases), text=True, stdout=subprocess.PIPE, check=True,
    )
    answers = json.loads(result.stdout)
    counts = Counter()
    for i, (case, answer) in enumerate(zip(cases, answers, strict=True)):
        try:
            verify(case, answer, counts)
        except Exception as exc:
            raise SystemExit(json.dumps(dict(seed=SEED, index=i, reason=str(exc),
                                              case=case, answer=answer), indent=2)) from exc
    print(json.dumps(dict(seed=SEED, cases=len(cases), coverage=dict(sorted(counts.items()))),
                     indent=2))


if __name__ == '__main__':
    main()
