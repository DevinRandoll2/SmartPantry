// Experimental on-device recognition. Predictions are suggestions, not verified labels.
let modelPromise;
const RULES = [
  // MobileNet predictions are *suggestions only* and must be confirmed. In
  // particular, unlabelled fresh produce has no printed expiration date.
  [/\b(bread|loaf|bagel|pretzel|bun|roll|toast|bakery)\b/i,{product:'Bread',category:'Bakery',location:'Pantry'}],
  [/\bbanana\b/i,{product:'Bananas',category:'Produce',location:'Counter'}],
  [/\b(granny smith|apple)\b/i,{product:'Apples',category:'Produce',location:'Fridge'}],
  [/\borange\b/i,{product:'Oranges',category:'Produce',location:'Fridge'}],
  [/\b(strawberry|strawberries)\b/i,{product:'Strawberries',category:'Produce',location:'Fridge'}],
  [/\b(pineapple)\b/i,{product:'Pineapple',category:'Produce',location:'Fridge'}],
  [/\b(lemon)\b/i,{product:'Lemons',category:'Produce',location:'Fridge'}],
  [/\b(lime)\b/i,{product:'Limes',category:'Produce',location:'Fridge'}],
  [/\b(broccoli)\b/i,{product:'Broccoli',category:'Produce',location:'Fridge'}],
  [/\b(cauliflower)\b/i,{product:'Cauliflower',category:'Produce',location:'Fridge'}],
  [/\b(cucumber)\b/i,{product:'Cucumber',category:'Produce',location:'Fridge'}],
  [/\b(zucchini)\b/i,{product:'Zucchini',category:'Produce',location:'Fridge'}],
  [/\b(bell pepper)\b/i,{product:'Bell Peppers',category:'Produce',location:'Fridge'}],
  [/\b(cabbage)\b/i,{product:'Cabbage',category:'Produce',location:'Fridge'}],
  [/\b(carrot)\b/i,{product:'Carrots',category:'Produce',location:'Fridge'}],
  [/\b(tomato)\b/i,{product:'Tomatoes',category:'Produce',location:'Fridge'}],
  [/\b(lettuce|spinach)\b/i,{product:'Leafy Greens',category:'Produce',location:'Fridge'}],
  [/\b(potato)\b/i,{product:'Potatoes',category:'Produce',location:'Pantry'}],
  [/\b(cheeseburger|hamburger)\b/i,{product:'Burger',category:'Other',location:'Fridge'}],
  [/\bpizza\b/i,{product:'Pizza',category:'Other',location:'Fridge'}],
  [/\bice cream\b/i,{product:'Ice Cream',category:'Frozen',location:'Freezer'}]
];
function views(image) {
  const w=image.naturalWidth,h=image.naturalHeight;
  // Separate food regions from central stickers without fabricating image content.
  const boxes=[['full',0,0,w,h],['top',0,0,w,Math.round(h*.42)],['bottom',0,Math.round(h*.58),w,Math.round(h*.42)],['left',0,0,Math.round(w*.42),h],['right',Math.round(w*.58),0,Math.round(w*.42),h]];
  return boxes.map(([name,x,y,cw,ch])=>{
    const canvas=document.createElement('canvas');canvas.width=224;canvas.height=224;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,224,224);
    const scale=Math.min(224/cw,224/ch),dw=cw*scale,dh=ch*scale;
    ctx.drawImage(image,x,y,cw,ch,(224-dw)/2,(224-dh)/2,dw,dh);
    return {name,canvas};
  });
}
export async function recognizeAppearance(file) {
  if(!modelPromise) modelPromise=import('@tensorflow-models/mobilenet').then(async ({load})=>{
    await import('@tensorflow/tfjs');return load({version:2,alpha:0.5});
  }).catch(error=>{modelPromise=null;throw error;});
  const model=await modelPromise,url=URL.createObjectURL(file);
  try {
    const image=new Image();image.src=url;await image.decode();
    const predictions=[];
    for(const {name,canvas} of views(image)) {
      const result=await model.classify(canvas,10);
      for(const p of result) predictions.push({...p,view:name});
    }
    const matches=[];
    for(const p of predictions) for(const [regex,item] of RULES) {
      if(regex.test(p.className)) matches.push({...item,score:p.probability,label:p.className,view:p.view});
    }
    // Multiple overlapping views are correlated, so never sum their scores.
    matches.sort((a,b)=>b.score-a.score);
    if (matches.length) return {candidate:matches[0],predictions,alternatives:matches.slice(0,5)};
    // A jug is not necessarily milk: only suggest, never auto-fill.
    const jug = predictions.filter(p => /\b(water jug|jug|milk can|water bottle)\b/i.test(p.className))
      .sort((a,b)=>b.probability-a.probability)[0];
    if (jug && jug.probability >= 0.08) {
      return {candidate:{product:'Milk',category:'Dairy',location:'Fridge',
        score:Math.min(0.49,jug.probability),label:jug.className,view:jug.view,
        requiresConfirmation:true},predictions,alternatives:[]};
    }
    return {candidate:null,predictions,alternatives:[]};
  } finally {URL.revokeObjectURL(url);}
}
