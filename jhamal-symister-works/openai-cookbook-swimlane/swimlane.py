#!/usr/bin/env python3
# Copyright (C) 2026 Jhamal Symister
# Licensed under the MIT License.
"""Swimlane diagrams for agent workflows - OpenAI Cookbook style example.
Drawn by Jhamal Symister. Pure Python, no dependencies, no API key needed
for the diagram itself.

A swimlane shows WHO does WHAT in a multi-agent / human-in-the-loop flow:
lanes = actors (User, Agent, Tools, Reviewer), steps flow left to right.
Outputs Mermaid (renders on GitHub) and ASCII (renders anywhere).

Usage:
  python3 swimlane.py demo
  python3 swimlane.py selftest
"""
from __future__ import annotations
import sys
from dataclasses import dataclass, field

@dataclass
class Step:
    lane: str
    label: str
    kind: str = "task"          # task | decision | start | end
    next_label: str = ""        # edge label to the following step

@dataclass
class Swimlane:
    title: str
    lanes: list[str]
    steps: list[Step] = field(default_factory=list)

    def add(self, lane: str, label: str, kind: str = "task", next_label: str = "") -> "Swimlane":
        if lane not in self.lanes:
            raise ValueError(f"unknown lane {lane!r}; lanes are {self.lanes}")
        self.steps.append(Step(lane, label, kind, next_label))
        return self

    def to_mermaid(self) -> str:
        lines = ["flowchart LR", f'    %% {self.title}']
        ids = {}
        for lane in self.lanes:
            lines.append(f'    subgraph {lane.replace(" ", "_")}["{lane}"]')
            for i, s in enumerate(self.steps):
                if s.lane != lane:
                    continue
                nid = f"n{i}"
                ids[i] = nid
                shape = {"decision": ("{", "}"), "start": ("([", "])"),
                         "end": ("([", "])")}.get(s.kind, ("[", "]"))
                lines.append(f'        {nid}{shape[0]}"{s.label}"{shape[1]}')
            lines.append("    end")
        for i in range(len(self.steps) - 1):
            edge = f'|{self.steps[i].next_label}|' if self.steps[i].next_label else ""
            lines.append(f"    n{i} -->{edge} n{i+1}")
        return "\n".join(lines) + "\n"

    def to_ascii(self) -> str:
        width = max(len(s.label) for s in self.steps) + 4
        header = " | ".join(lane.center(width) for lane in self.lanes)
        lines = [self.title, header, "-" * len(header)]
        for s in self.steps:
            cells = []
            for lane in self.lanes:
                cells.append((f"[{s.label}]" if lane == s.lane else "").center(width))
            lines.append(" | ".join(cells))
        return "\n".join(lines) + "\n"

def demo() -> Swimlane:
    """Human-in-the-loop agent workflow, the Cookbook-shaped example."""
    return (Swimlane("Agent with human approval",
                     ["User", "Agent", "Tools", "Reviewer"])
        .add("User", "Ask question", "start")
        .add("Agent", "Plan + draft answer")
        .add("Tools", "Search / run code")
        .add("Agent", "Check sources", "decision", "grounded")
        .add("Reviewer", "Approve exact copy", "decision", "approved")
        .add("User", "Receive answer", "end"))

def selftest():
    s = demo()
    m, a = s.to_mermaid(), s.to_ascii()
    checks = [
        ("lanes present", all(l in m for l in s.lanes)),
        ("steps chained", m.count("-->") == len(s.steps) - 1),
        ("decision shape", '{"Check sources"}' in m),
        ("ascii renders lanes", "Reviewer" in a and "[Approve exact copy]" in a),
        ("unknown lane refused", _raises(lambda: s.add("Nobody", "x"))),
    ]
    for name, ok in checks:
        print(f"{'PASS' if ok else 'FAIL'}  {name}")
    passed = sum(ok for _, ok in checks)
    print(f"selftest {passed}/{len(checks)} PASS")
    if passed != len(checks):
        sys.exit(1)

def _raises(fn) -> bool:
    try:
        fn(); return False
    except ValueError:
        return True

if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "demo"
    if cmd == "selftest":
        selftest()
    else:
        s = demo()
        print(s.to_ascii())
        print("```mermaid")
        print(s.to_mermaid(), end="")
        print("```")
