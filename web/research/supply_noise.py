"""Seeded synthetic stress test using the actual local forecast and replay."""
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory

WEB = Path(__file__).resolve().parents[1]
with TemporaryDirectory() as folder:
    tmp = Path(folder)
    for file in ("core", "forecast", "supply/decision", "supply/backtest", "supply/attendance"):
        source = (WEB / f"src/{file}.ts").read_text()
        for path in ("./core", "../core", "./supply/decision", "../forecast"):
            source = source.replace(f'"{path}"', f'"./{Path(path).name}.ts"')
        (tmp / f"{Path(file).name}.ts").write_text(source)
    (tmp / "node_modules").symlink_to(WEB / "node_modules")
    (tmp / "run.mjs").write_text("""
import { attendance } from './attendance.ts'
import { demo } from './core.ts'
import { forecast } from './forecast.ts'
import { replay, summarize } from './backtest.ts'
const meals=demo().meals.reverse()
const dishes=[...new Set(meals.flatMap(m=>m.dishes.map(d=>d.name)))]
const rows=dishes.flatMap(d=>replay(meals,d,4,500))
console.log('replay',rows.length,summarize(rows,4))
let errors=[],selected=[]
for(const dish of dishes){
  selected.push(forecast(meals,dish,{date:new Date(Date.parse(meals.at(-1).date)+86400000)
  .toISOString().slice(0,10),people:100,event:false,menu:meals.at(-1).dishes.map(d=>d.name)}).result.selected)
  for(const [i,m] of meals.entries()){
    if(meals.slice(0,i).filter(r=>r.dishes.some(x=>x.name===dish)).length<8) continue
    const d=m.dishes.find(d=>d.name===dish)
    if(!d) continue
    const f=forecast(meals.slice(0,i),dish,{...m,menu:m.dishes.map(d=>d.name)}).result
    errors.push(Math.abs(f.estimate-d.prepared+d.unserved))
  }
}
console.log('demo',selected,errors.length,errors.reduce((a,b)=>a+b)/errors.length)
let seed=20261220
const random=()=> (seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296
const gaussian=()=>Math.sqrt(-2*Math.log(1-random()))*Math.cos(2*Math.PI*random())
function draw(i){
  const date=new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10)
  const people=80+Math.floor(random()*41), event=random()<.35
  const weather={high:15+random()*20,rain:random()<.5?0:random()*20}
  const menu=random()<.5?['a']:['a','b']
  const prepared=Math.round(people*(150+15*gaussian()))
  return {date,people,event,weather,menu,short:false,dishes:menu.map(name=>({name,prepared,unserved:0}))}
}
for(const n of [8,12,20,30,60]){
  let selected=0, risk=0, short=0, covered=0, autoRisk=0, autoShort=0, autoCovered=0, dinersCovered=0
  for(let j=0;j<1500;j++){
    const rows=Array.from({length:n},(_,i)=>draw(i)),target=draw(n)
    const result=forecast(rows,'a',{...target,batch:1,ratio:4}).result
    const q=result.decision,actual=target.dishes[0].prepared
    const a=attendance(rows,target)
    const joint=forecast(rows,'a',{...target,people:a.people,predicted:a.predicted,batch:1,ratio:4}).result.decision
    autoRisk+=joint.risk
    autoShort+=Number(joint.prepare<actual)
    autoCovered+=Number(joint.lower<=actual&&actual<=joint.upper)
    if(a.range) dinersCovered+=Number(a.range.low<=target.people&&target.people<=a.range.high)
    selected+=Number(result.useModel)
    risk+=q.risk
    short+=Number(q.prepare<actual)
    covered+=Number(q.lower<=actual&&actual<=q.upper)
  }
  console.log(n,{selected,risk:risk/1500,short,covered,autoRisk:autoRisk/1500,autoShort,autoCovered,dinersCovered})
}
// Crowd sizes that differ threefold: regular lunches of 60, events of 180.
seed=20261220
for(const [label,spread] of [['0',()=>0],['6',()=>6],['10% of crowd',size=>size*.1]]){
  const groups=[60,180].map(size=>({size,risk:0,short:0,covered:0}))
  for(let j=0;j<500;j++){
    const row=(i,event)=>{
      const size=event?180:60, people=size+Math.round(spread(size)*gaussian())
      const prepared=Math.round(people*(150+15*gaussian()))
      return {date:new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10),people,event,weather:null,short:false,
        dishes:[{name:'a',prepared,unserved:0}]}
    }
    const rows=Array.from({length:120},(_,i)=>row(i,i%2===1))
    for(const g of groups){
      const target=row(120,g.size===180), a=attendance(rows,target)
      const q=forecast(rows,'a',{date:target.date,event:target.event,people:a.people,predicted:a.predicted,batch:1,ratio:4}).result.decision
      const actual=target.dishes[0].prepared
      g.risk+=q.risk/500
      g.short+=Number(q.prepare<actual)
      g.covered+=Number(q.lower<=actual&&actual<=q.upper)
    }
  }
  console.log('groups, diner SD',label,groups)
}
""")
    run(["node", tmp / "run.mjs"], check=True)
