# Copyright (C) 2026 Jhamal Symister. GPL-2.0 dual licensed.
def stamp(proof): return {"bank_record":"REAL","receipt":"REPORTED"}.get(proof,"UNVERIFIED")
def watch_only(address): return address.startswith(("bc1","0x")) and len(address)>20  # public only, never seed/key
def compliance_gate(prod,consent,partner): return "ALLOWED" if all([prod,consent,partner]) else "SANDBOX_ONLY"
if __name__=="__main__":
    assert stamp("bank_record")=="REAL" and compliance_gate(False,True,True)=="SANDBOX_ONLY"
    print("SELFTEST PASS")
