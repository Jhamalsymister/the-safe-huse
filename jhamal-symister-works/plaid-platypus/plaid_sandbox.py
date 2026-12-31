#!/usr/bin/env python3
# Copyright (C) 2026 Jhamal Symister. GPL-2.0, dual licensed.
import os, json, urllib.request
BASE="https://sandbox.plaid.com"
INST="ins_109508"  # First Platypus Bank, sandbox test institution
def post(path, body):
    cid=os.environ.get("PLAID_CLIENT_ID"); sec=os.environ.get("PLAID_SECRET")
    if not cid or not sec: raise SystemExit("Set PLAID_CLIENT_ID and PLAID_SECRET (sandbox) in environment — never in code/chat.")
    body={**body,"client_id":cid,"secret":sec}
    req=urllib.request.Request(BASE+path,data=json.dumps(body).encode(),headers={"Content-Type":"application/json"})
    with urllib.request.urlopen(req,timeout=30) as r: return json.load(r)
def main():
    # Sandbox public token for First Platypus Bank, then exchange, then transactions sync
    pt=post("/sandbox/public_token/create",{"institution_id":INST,"initial_products":["transactions"]})
    ex=post("/item/public_token/exchange",{"public_token":pt["public_token"]})
    tx=post("/transactions/sync",{"access_token":ex["access_token"]})
    print(json.dumps({"institution":"First Platypus Bank (sandbox, fictional)","added":len(tx.get("added",[]))},indent=2))
if __name__=="__main__":
    if os.environ.get("PLAID_CLIENT_ID"): main()
    else: print("SANDBOX READY: First Platypus Bank ins_109508 — set PLAID_CLIENT_ID/PLAID_SECRET to run. No keys stored.")
