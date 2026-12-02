"""Regenerate the deck's offline Layer Atlas from the maintained PanGu page."""
from pathlib import Path
import re

DECK = Path(__file__).resolve().parent
ROOT = DECK.parent
SOURCE = ROOT / "layer_stack" / "pangu-layer-stack_2.html"
DESTINATION = DECK / "assets" / "layer-live"
ARCHITECTURE_CSS = """\
body.architecture-only{background:#111}
.architecture-only main{padding:0;display:block}
.architecture-only main>:not(.workspace-split),.architecture-only .workspace-split>:not(.atlas-pane),.architecture-only .atlas-pane>:not(.view),.architecture-only .view>:not(#scene){display:none!important}
.architecture-only .workspace-split,.architecture-only .atlas-pane,.architecture-only .view{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;margin:0!important;padding:0!important;display:block!important}
.architecture-only #scene{position:absolute!important;inset:0;width:100%;height:100%;min-height:0;max-height:none;pointer-events:none;transform:none!important}
.architecture-only .ground-rail,.architecture-only #guides,.architecture-only #flow-ports,.architecture-only #side-rms,.architecture-only .layer-rms-value,.architecture-only .layer-rms-label{display:none!important}
.architecture-only.architecture-autoplay .ground-rail{display:initial!important}
.architecture-only *{animation:none!important;transition:none!important}
.architecture-only .plane .outline{stroke:#666!important;stroke-width:1!important;fill:#131313!important}
"""
ARCHITECTURE_FLAGS = """\
const architectureOnly=new URLSearchParams(location.search).get('presentation')==='architecture';
const architectureAutoplay=architectureOnly&&new URLSearchParams(location.search).get('autoplay')==='1';
if(architectureOnly)document.body.classList.add('architecture-only');
if(architectureAutoplay)document.body.classList.add('architecture-autoplay');
"""
EMBEDDED_BOOT = """\
let embeddedPlayback=false,architectureReady=false;
window.addEventListener('message',event=>{if(event.origin!==location.origin||event.source!==parent||event.data?.type!=='deck-layer-playback')return;embeddedPlayback=event.data.playing===true;if(architectureAutoplay&&!architectureReady)return;if(embeddedPlayback)startMB(true);else pauseMB();});
async function boot(){
 if(architectureOnly&&!architectureAutoplay){
  stepDemo=false;showAnomaly=false;selected=-1;
  for(const l of layers){
   const g=groups[l];g.classList.remove('chosen','has-anomaly','preview');
   g.querySelector('[data-matrix]').innerHTML=window.LayerStackFace.render({layer:l,mode:'activation',ready:true,detailed:false,anomalySamples:[],rms:0});
   displayedPositions[l]=position(l);
  }
  paintGeometry();
  for(const l of layers){annotation.append(labels[l]);labels[l].textContent='L'+l;labels[l].style.display=l%8===0||l===48?'':'none';labels[l].setAttribute('opacity','1');labels[l].setAttribute('font-size','24')}
  document.getElementById('scene').setAttribute('viewBox','40 -300 2400 1370');
  document.getElementById('scene').setAttribute('aria-label','模型的 49 层 2.5D 架构：从 L0 到 L48');
  parent.postMessage({type:'layer-architecture-ready'},location.origin);return;
 }

 const hiddenResults=await Promise.all(Array.from({length:50},(_,boundary)=>dataSource.queryHidden(queryContext(),boundary)));
 hiddenResults.forEach((result,boundary)=>{if(result.status!=='missing')hiddenSnapshots.set(boundary,result)});
 if(await syncScenarioData()){architectureReady=true;if(parent===window||(architectureAutoplay&&embeddedPlayback))startMB(true);paintGeometry();if(parent!==window)parent.postMessage({type:'layer-demo-ready'},location.origin)}
}
"""


def replace_once(text, before, after):
    if text.count(before) != 1:
        raise ValueError(f"PanGu source adapter expected one occurrence of {before!r}")
    return text.replace(before, after, 1)


def sync():
    DESTINATION.mkdir(parents=True, exist_ok=True)
    html = SOURCE.read_text()
    html = replace_once(html, "</style>", ARCHITECTURE_CSS + "\n</style>")
    html = replace_once(html, "let selected=0,mode=", ARCHITECTURE_FLAGS + "\nlet selected=0,mode=")
    html = replace_once(html, "showAnomaly=true;const layers", "showAnomaly=!architectureOnly;const layers")
    begin = html.index("async function boot(){")
    end = html.index("\nboot();", begin)
    html = html[:begin] + EMBEDDED_BOOT + html[end:]

    def local_asset(match):
        attribute, relative = match.groups()
        source = (SOURCE.parent / relative).resolve()
        target = DESTINATION / (source.name if relative.startswith("../") else relative)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(source.read_bytes())
        return f'{attribute}="{target.relative_to(DESTINATION).as_posix()}"'

    html = re.sub(r'(src|href)="((?:\.\./)?[^":#]+?\.(?:js|css))"', local_asset, html)
    (DESTINATION / SOURCE.name).write_text(html)


if __name__ == "__main__":
    sync()
