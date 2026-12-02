"""Build the launch-style HTML presentation from the packaged base template."""
from pathlib import Path
import json
import re

ROOT=Path(__file__).resolve().parent
base=(ROOT/'assets/build/base.html').read_text()
template=(ROOT/'assets/build/deck-template.html').read_text()
nav_css=template[template.index('/* ===== 三视图导航'):template.index('/* ===== 放大预览')]
styles=nav_css+'\n'+(ROOT/'launch.css').read_text()
html=re.sub(r'<style>.*?</style>',lambda _: '<style>\n'+styles+'\n</style>',base,count=1,flags=re.S)
import runpy
runpy.run_path(str(ROOT/'sync-layer-live.py'))['sync']()
runpy.run_path(str(ROOT/'sync-tensor-assets.py'))['sync']()
renderer=runpy.run_path(str(ROOT/'render-decision-framework.py'))
slides=renderer['apply']((ROOT/'launch-slides.html').read_text())
import hashlib
slides=re.sub(r'src="(assets/(?:glyph-library/index.html|pattern-library/patterns.html))\?embed=1"',lambda m:'src="'+m[1]+'?embed=1&amp;asset='+hashlib.sha256((ROOT/m[1]).read_bytes()).hexdigest()[:10]+'"',slides)

planes=[]
for i in range(49):
    face=(ROOT/f'assets/layer-faces/layer-{i}.svg').read_text() if i==18 else f'<img src="assets/layer-faces/layer-{i}.svg" alt="" loading="eager">'
    planes.append(f'<div class="layer-plane {"selected-plane" if i==18 else ""}" style="--i:{i};z-index:{i}"><span class="layer-number">L{i}</span>{face}</div>')
slides=slides.replace('<div class="layer-stack" id="layer-stack"></div>','<div class="layer-stack" id="layer-stack">'+''.join(planes)+'</div>')
slides=slides.replace('<img src="assets/layer-faces/layer-18.svg" alt="画布中的 L18 单层计算结构，复用已有 renderer">',(ROOT/'assets/layer-faces/layer-18.svg').read_text().replace('stack-face-arrow','fw-stack-face-arrow').replace('<svg ','<svg role="img" aria-label="L18 单层计算结构" ',1))
html=re.sub(r'<main id="deck">.*?</main>',lambda _: '<main id="deck">\n'+slides+'\n</main>',html,flags=re.S)
notes=json.loads((ROOT/'speaker-notes.json').read_text())
html=re.sub(r'<script id="speaker-data" type="application/json">.*?</script>',lambda _:'<script id="speaker-data" type="application/json">'+json.dumps(notes,ensure_ascii=False).replace('</','<\\/')+'</script>',html,flags=re.S)
# Presenter notes are a persistent non-modal rail, so keyboard playback stays available.
a=html.index(' const notes=JSON.parse(document.querySelector("#speaker-data")') if ' const notes=JSON.parse(document.querySelector("#speaker-data")' in html else html.index(" const notes=JSON.parse(document.querySelector('#speaker-data')")
b=html.index('\n})();',a)
html=html[:a]+html[b:]
html=re.sub(r'<dialog class="speaker-dialog".*?</dialog>', '<aside class="speaker-panel" aria-label="当前分镜讲稿"><div class="pinned-notes-content" aria-live="polite"></div></aside>', html, flags=re.S)
html=html.replace('aria-haspopup="dialog"','aria-expanded="true"').replace('讲稿 · N</button>','讲稿 · N</button>')
html=html.replace("if(e.target.closest('[data-prev]'))goTo(current-1);if(e.target.closest('[data-next]'))goTo(current+1);", "if(e.target.closest('[data-prev]'))window.DeckMotion?.back();if(e.target.closest('[data-next]'))window.DeckMotion?.advance();")
html=html.replace('四页总览','六页总览').replace('上一页（←）','上一画面（←）').replace('下一页（→）','下一画面（→）')
html=html.replace('aria-label="上一页"','aria-label="上一画面"').replace('aria-label="下一页"','aria-label="下一画面"')
html=html.replace('Draft 01</title>','Launch Draft 06</title>')
html=html.replace('<span class="deck-position"','<button type="button" data-play title="暂停分步演示（P）" aria-label="暂停分步演示">暂停</button><span class="deck-position"',1)
html=html.replace('上一页（←）','上一页（PageUp）').replace('下一页（→）','下一页（PageDown）')
html=html.replace('<div class="lightbox"','<div class="launch-hint">空格 暂停 / 继续　← → 翻帧　PageUp / PageDown 翻页　R 返回第一页　N 讲稿</div><div class="scene-progress" aria-hidden="true"><i></i></div>\n<div class="lightbox"',1)
# Adapt the supplied navigation runtime to a stationary presentation stage.
html=html.replace("clone.querySelectorAll('[id]').forEach", "clone.querySelectorAll('canvas').forEach(function(c,i){var source=slide.querySelectorAll('canvas')[i];if(source)c.getContext('2d').drawImage(source,0,0);});\n    clone.querySelectorAll('[id]').forEach")
html=html.replace('window.deckCurrent=current;', '''window.deckCurrent=current;
    slides.forEach(function(s,i){s.dataset.active=String(i===current);s.inert=i!==current;s.setAttribute('aria-hidden',String(i!==current));});''')
html=html.replace("function setView(view,moveFocus){", "function setView(view,moveFocus){\n    document.dispatchEvent(new CustomEvent('deck:view',{detail:{view:view}}));")
html=html.replace("return '#'+s.id===location.hash;", "return '#'+s.id===(location.hash==='#system-workflow'?'#system':location.hash);", 1)
html=html.replace("history.replaceState(null,'','#'+slides[current].id);", "if(location.hash!=='#system-workflow'||slides[current].id!=='system')history.replaceState(null,'','#'+slides[current].id);", 1)
observer=r'  var observer=new IntersectionObserver.*?slides\.forEach\(function\(s\)\{observer\.observe\(s\);\}\);'
html,n=re.subn(observer,'',html,count=1,flags=re.S)
if n!=1: raise RuntimeError('Template observer adapter no longer matches')
forward="else if(['ArrowDown','ArrowRight','PageDown',' '].includes(e.key)){e.preventDefault();goTo(current+1);}"
back="else if(['ArrowUp','ArrowLeft','PageUp'].includes(e.key)){e.preventDefault();goTo(current-1);}"
assert forward in html and back in html
html=html.replace(forward,"else if(e.key===' '){e.preventDefault();if(!e.repeat)window.DeckMotion?.toggle();}\n    else if(['ArrowDown','ArrowRight'].includes(e.key)){e.preventDefault();if(window.DeckMotion)window.DeckMotion.advance();else goTo(current+1);}\n    else if(e.key==='PageDown'){e.preventDefault();goTo(current+1);}")
html=html.replace(back,"else if(['ArrowUp','ArrowLeft'].includes(e.key)){e.preventDefault();if(window.DeckMotion)window.DeckMotion.back();else goTo(current-1);}\n    else if(e.key==='PageUp'){e.preventDefault();goTo(current-1);}")
html=html.replace("window.addEventListener('resize',sizeThumbs);", "window.DeckNav={goTo:goTo,setView:setView};\n  window.addEventListener('resize',sizeThumbs);")
data={'d23':json.loads((ROOT/'assets/swimlane-d23.json').read_text()),'sample':json.loads((ROOT/'assets/layer18-sample.json').read_text())}
deps='<script id="launch-data" type="application/json">'+json.dumps(data,ensure_ascii=False).replace('</','<\\/')+'</script>\n<script src="assets/scale-model.js"></script>\n<script src="assets/visual-system.js"></script>\n<script src="launch.js?v=SCRIPT_FINGERPRINT"></script>'
deps=deps.replace('SCRIPT_FINGERPRINT',hashlib.sha256((ROOT/'launch.js').read_bytes()).hexdigest()[:12])
html=html.replace('查看当前页讲稿与来源（N）','查看当前分镜讲稿（N）').replace('查看当前页讲稿与来源 (N)','查看当前分镜讲稿（N）')
html=html.replace('</body>',deps+'\n</body>')
html=html.replace('<head>', '<head>\n<meta http-equiv="Cache-Control" content="no-cache, no-store, must-revalidate">',1)
(ROOT/'index.html').write_text(html)
print('Built Launch Draft 06: 6 scenes, variable builds per scene, source-derived animated data.')
