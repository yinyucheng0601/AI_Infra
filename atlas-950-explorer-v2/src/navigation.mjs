const icons={
  'npu-blade':'M2 4h20v16H2ZM5 7v4h2V7Zm4 0v4h2V7Zm4 0v4h2V7Zm4 0v4h2V7ZM5 13v4h2v-4Zm4 0v4h2v-4Zm4 0v4h2v-4Zm4 0v4h2v-4Z',
  'cpu-blade':'M2 4h20v16H2ZM5 9v6h6V9Zm8 0v6h6V9Z',
  'rack':'m12 2 9 5-9 5-9-5Z M3 9l8 4v9l-8-5Z M13 13l8-4v8l-8 5Z',
  'compute':'M2 3h20v8H2Zm0 10h20v8H2Z',
  'npu':'M5 5h14v14H5ZM1 8h4v2H1Zm18 0h4v2h-4ZM8 1h2v4H8Zm0 18h2v4H8Z',
  'ai-die':'M2 3h9v8H2ZM13 3h9v8h-9ZM2 13h9v8H2ZM13 13h9v8h-9Z',
  'ai-core':'M2 4h4v16H2Zm6 0h8v5H8Zm0 7h8v9H8Zm10-7h4v16h-4Z',
  'npu-package':'M5 5h14v14H5ZM1 8h4v2H1Zm18 0h4v2h-4Z',
  'cpu':'M6 6h12v12H6ZM8 1h2v4H8Zm6 0h2v4h-2ZM8 19h2v4H8Zm6 0h2v4h-2ZM1 8h4v2H1Zm0 6h4v2H1Zm18-6h4v2h-4Zm0 6h4v2h-4Z',
  'network':'M2 2h8v8H2Zm12 0h8v8h-8ZM2 14h8v8H2Zm12 0h8v8h-8Z',
  'optical':'M3 4h5v6H3zM16 14h5v6h-5zM5 10v3a5 5 0 0 0 5 5h6v-2h-6a3 3 0 0 1-3-3v-3zM16 3h5v7h-5zM8 6h8v2H8z',
  'orthogonal':'M5 5h14v14H5ZM1 8h4v2H1Zm18 0h4v2h-4ZM8 1h2v4H8Zm0 18h2v4H8Z',
  'trace':'M8 5l-7 7 7 7 2-2-5-5 5-5Zm8 0-2 2 5 5-5 5 2 2 7-7ZM13 3h2l-4 18H9Z',
  'cluster':'M2 3h6v18H2Zm7 0h6v18H9Zm7 0h6v18h-6ZM3 5v2h4V5Zm7 0v2h4V5Zm7 0v2h4V5Z',
  'operators':'M2 3h5v5H2Zm7 0h5v5H9Zm7 0h5v5h-5ZM2 10h5v5H2Zm7 0h5v5H9Zm7 0h5v5h-5ZM2 17h5v5H2Zm7 0h5v5H9Zm7 0h5v5h-5Z',
  'communication':'M3 3h7v7H3Zm11 0h7v7h-7ZM3 14h7v7H3Zm11 0h7v7h-7ZM10 5h4v2h-4Zm0 12h4v2h-4ZM5 10h2v4H5Zm12 0h2v4h-2Z',
  'patch':'M8 1h8v7h-3v4h7v4h3v7h-7v-7h2v-2H6v2h2v7H1v-7h3v-4h7V8H8Z',
}

const hardware=[
  ['rack','计算机柜',[
    ['compute','计算刀片',[
      ['npu-blade','NPU 刀片',[
        ['npu','NPU 模组',[['npu-package','950DT 封装',[
          ['ai-die','AI Die',[['ai-core','AI Core']]]
        ]]]]
      ],'inner'],
      ['cpu-blade','CPU 刀片',[['cpu','处理器']],'inner']
    ],'inner'],
    ['network','灵衢互联',[
      ['patch','I/O 转换刀片'],
      ['optical','光口配对'],
      ['orthogonal','正交对接示意']
    ],'switch-inner']
  ]],
  ['cluster','集群概览']
]
const operators=[
  ['communication','通信算子'],
  ['operators','计算算子'],
  ['trace','代码单步']
]

export function renderNavigation(){
  return [['hardware','探索硬件',hardware],['operators','算子',operators]].map(([id,title,items])=>
    `<div role="group" aria-labelledby="nav-${id}"><div class="menu-caption" id="nav-${id}">${title}</div>${renderItems(items)}</div>`
  ).join('\n')
}

function renderItems(items,parent='',depth=0){
  return items.map(([key,title,children=[],scene=key])=>{
    if(!icons[key])throw Error('Missing menu icon: '+key)
    const attrs=parent?' data-parent="'+parent+'"':''
    const branch=children.length>0,open=key==='rack'
    const toggle=branch?`<button data-branch="${key}" aria-label="${open?'收起':'展开'}${title}" aria-expanded="${open}" aria-controls="children-${key}"><svg viewBox="0 0 16 16"><path d="M6 3l5 5-5 5-1.2-1.2L8.6 8 4.8 4.2Z"/></svg></button>`:''
    const subtree=branch?`<div id="children-${key}" role="group" aria-label="${title}"${open?'':' hidden'}>${renderItems(children,key,depth+1)}</div>`:''
    return `<div class="nav-row" style="--level:${depth}"><button data-view="${key}" data-scene="${scene}"${attrs}><svg aria-hidden="true" viewBox="0 0 24 24"><path fill-rule="evenodd" d="${icons[key]}"/></svg><span>${title}</span></button>${toggle}</div>${subtree}`
  }).join('\n')
}
