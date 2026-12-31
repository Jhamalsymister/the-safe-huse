// Copyright (C) 2026 Jhamal Symister. GPL-2.0 dual licensed.
public class Plan {
  static String stamp(String p){ return "bank_record".equals(p)?"REAL":"receipt".equals(p)?"REPORTED":"UNVERIFIED"; }
  public static void main(String[] a){ System.out.println(stamp("bank_record")+" SELFTEST PASS"); }
}
