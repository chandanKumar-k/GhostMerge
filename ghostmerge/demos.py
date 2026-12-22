"""Tiny real Git histories. Each example changes two separate files."""
from pathlib import Path
import json
from .gitops import git

SCENARIOS = {
 "checkout": {
    "title":"Checkout", "repo":"checkout-service","function":"total", "arg":"subtotal",
    "base":"return subtotal", "unit":"₹", "min":0,
    "l":("sales","sale","feature/sale","return subtotal * 60 // 100 if member else 0","member"),
    "r":("coupons","voucher","feature/coupon","return 50 if coupon else 0","coupon"),
    "op":"-", "values":[100,105,110,115,120,125,140,150,175,200,250,300,400,500,750,1000],
    "summary":"A member sale and a fixed coupon can push the same order below zero.",
    "rule":"An order total must be at least ₹0."
 },
 "quota": {
    "title":"Storage quota","repo":"quota-service","function":"quota","arg":"storage",
    "base":"return storage", "unit":"GB", "max":100,
    "l":("referrals","referral","feature/referral","return 15 if invited else 0","invited"),
    "r":("rewards","reward","feature/reward","return 20 if loyal else 0","loyal"),
    "op":"+", "values":[10,20,30,40,45,50,55,60,65,70,75,80],
    "summary":"Two independent storage bonuses can exceed a plan's 100 GB cap.",
    "rule":"A plan can allocate at most 100 GB."
 },
 "shipping": {
    "title":"Shipping", "repo":"shipping-service","function":"fee","arg":"standard",
    "base":"return standard", "unit":"₹","min":0,
    "l":("members","perk","feature/perk","return 10 if member else 0","member"),
    "r":("delivery","pickup","feature/pickup","return 15 if collect else 0","collect"),
    "op":"-", "values":[25,30,35,40,45,50,60,75,90,120],
    "summary":"A smaller membership discount and a pickup discount stay inside the allowed range.",
    "rule":"A shipping fee must be at least ₹0."
 }
}


def create(folder, scenario):
    d=SCENARIOS[scenario]
    repo=Path(folder)/d["repo"]
    repo.mkdir(parents=True)
    git(repo,"init","-q","-b","main")
    arg,x,y=d["arg"],d["l"],d["r"]
    def helper(h, changed):
        body=h[3] if changed else "return 0"
        return f"def {h[1]}({arg}, {h[4]}):\n    {body}\n"
    def write(name,text):
        (repo/(name+".py")).write_text(text,encoding="utf8",newline="\n")
    for h in (x,y):
        write(h[0],helper(h,False))
    code=(f"from {x[0]} import {x[1]}\nfrom {y[0]} import {y[1]}\n\n\n"
          f"def {d['function']}({arg}, {x[4]}, {y[4]}):\n"
          f"    first = {x[1]}({arg}, {x[4]})\n"
          f"    second = {y[1]}({arg}, {y[4]})\n"
          f"    {d['base']} {d['op']} first {d['op']} second\n")
    write("service",code)
    c={"target":"service:"+d["function"], "unit":d["unit"],
       "grid":{arg:d["values"],x[4]:[False,True],y[4]:[False,True]}}
    for k in ("min","max"):
        if k in d:
            c[k]=d[k]
    (repo/"contract.json").write_text(json.dumps(c,indent=2)+"\n",encoding="utf8")
    git(repo,"add",".")
    git(repo,"commit","-qm","Add service and pricing rules")
    for h in (x,y):
        git(repo,"switch","-qc",h[2],"main")
        write(h[0],helper(h,True))
        git(repo,"commit","-qam","Enable "+h[1])
    git(repo,"switch","-q","main")
    return repo,c,x[2],y[2]
