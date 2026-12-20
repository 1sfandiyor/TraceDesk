"""Bundle the review desk into one offline HTML document without a JS toolchain."""
import json
from . import ROOT


def render(server=False):
    page = (ROOT/"web/index.html").read_text(encoding="utf-8")
    for name in ("style.css", "desk.js"):
        page = page.replace("@@"+name+"@@", (ROOT/"web"/name).read_text(encoding="utf-8"))
    data = {key: json.loads((ROOT/"artifacts"/(key+".json")).read_text())
            for key in ("model","metrics","queue")}
    embed = json.dumps(data, separators=(",", ":"), allow_nan=False).replace("<", "\\u003c")
    return page.replace("@@server@@", json.dumps(server)).replace("@@data@@", embed)


if __name__ == "__main__":
    (ROOT/"TraceDesk.html").write_text(render(), encoding="utf-8")
