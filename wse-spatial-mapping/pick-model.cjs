module.exports=async function pickModel(p,id,value){
 const trigger=await p.locator('#model-picker').evaluate(n=>n.closest('#devices')?'#device-trigger':'#position-trigger')
 await p.click(trigger)
 await p.selectOption(id,String(value))
 await p.keyboard.press('Escape')
}
