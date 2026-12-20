"""Replay PlateWise's synthetic meals with two committed TypeScript forecasts."""
from pathlib import Path
from subprocess import check_output, run
from tempfile import TemporaryDirectory

WEB = Path(__file__).resolve().parents[1]
with TemporaryDirectory() as folder:
    tmp = Path(folder)
    # Use the same shared demo and decision module for both forecast snapshots.
    for name, source in (("old", "559046b"), ("single", "803b642")):
        ts = check_output(["git", "show", source + ":web/src/forecast.ts"],
                          cwd=WEB, text=True)
        ts = ts.replace('"./core"', '"./core.ts"').replace(
            '"./supply/decision"', '"./decision.ts"')
        (tmp / (name + ".ts")).write_text(ts)
    (tmp / "core.ts").write_text((WEB / "src/core.ts").read_text())
    (tmp / "decision.ts").write_text((WEB / "src/supply/decision.ts").read_text()
                                     .replace('"../core"', '"./core.ts"'))
    (tmp / "node_modules").symlink_to(WEB / "node_modules")
    (tmp / "compare.mjs").write_text("""
import { demo } from './core.ts'
import { forecast as old } from './old.ts'
import { forecast as single } from './single.ts'
const meals = demo().meals.reverse()
for (const forecast of [old, single]) {
  const errors = meals.flatMap((m,i) => m.dishes.flatMap(d => {
    const past=meals.slice(0,i)
    if(past.filter(row=>row.dishes.some(x=>x.name===d.name)).length<8) return []
    const target = { date:m.date, people:m.people, event:m.event,
                     weather:m.weather, menu:m.dishes.map(x=>x.name) }
    const {estimate} = forecast(past,d.name,target).result
    return Math.abs(Math.round(estimate) - (d.prepared - d.unserved))
  }))
  console.log(forecast===old?'559046b':'803b642', errors.length,
              errors.reduce((a,b)=>a+b,0)/errors.length)
}
""")
    run(["node", tmp / "compare.mjs"], check=True)
