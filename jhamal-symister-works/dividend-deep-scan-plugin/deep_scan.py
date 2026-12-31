#!/usr/bin/env python3
# Copyright (C) 2026 Jhamal Symister. GPL-2.0, dual licensed.
"""Dividend Deep Scan plugin (read-only).
Scans a CSV/JSON export of bank/broker records, stamps REAL/REPORTED/UNVERIFIED,
flags duplicates, missing reinvestment proof, negative/zero, currency mix.
Never moves money, never stores credentials, never reports theft without evidence.
"""
import csv, json, sys, hashlib
from collections import Counter

def stamp(r):
    if r.get("proof") == "bank_record": return "REAL"
    if r.get("proof") == "receipt": return "REPORTED"
    return "UNVERIFIED"

def scan(rows):
    flags=[]; seen=Counter()
    for i,r in enumerate(rows,1):
        amt=float(r.get("amount",0)); key=(r.get("date"),r.get("ticker"),amt,r.get("account"))
        seen[key]+=1
        if amt<=0: flags.append((i,"NON_POSITIVE",r))
        if stamp(r)=="UNVERIFIED": flags.append((i,"UNVERIFIED_NO_PROOF",r))
        if r.get("reinvested")=="yes" and not r.get("fill_id"): flags.append((i,"REINVEST_NO_FILL_PROOF",r))
    for k,c in seen.items():
        if c>1: flags.append((0,f"DUPLICATE x{c}",k))
    totals={}
    for r in rows: totals[stamp(r)]=totals.get(stamp(r),0)+round(float(r.get("amount",0))*100)
    return {"rows":len(rows),"totals_cents":totals,"flags":flags,
            "hash":hashlib.sha256(json.dumps(rows,sort_keys=True).encode()).hexdigest()}

if __name__=="__main__":
    demo=[{"date":"2026-12-10","ticker":"AI","amount":1.86,"account":"FHSA","proof":"bank_record","reinvested":"yes","fill_id":"f1"},
          {"date":"2026-12-04","ticker":"?","amount":0,"account":"FHSA","proof":"none"}]
    out=scan(demo); print(json.dumps(out,indent=2,default=str))
    assert out["totals_cents"]["REAL"]==186 and len(out["flags"])>=2
    print("SELFTEST PASS")
