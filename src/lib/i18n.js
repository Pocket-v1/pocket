// Arabic / RTL layer. English stays the source text in the code; when the user picks
// Arabic, visible UI strings that exactly match the dictionary are swapped in the DOM.
// User data (names, notes, amounts) is never in the dictionary, so it stays as typed.
import AR from './i18n.ar.json';
import {AR_PATTERNS} from './i18n.patterns.js';

const KEY='pocket.lang';
export const getLang=()=>{try{return localStorage.getItem(KEY)==='ar'?'ar':'en'}catch{return 'en'}};
export const isRTL=()=>getLang()==='ar';
export function setLang(lang){
  try{localStorage.setItem(KEY,lang==='ar'?'ar':'en')}catch{}
  window.location.reload();
}

const ATTRS=['placeholder','title','aria-label'];
const SKIP='script,style,textarea,code,pre,[data-no-i18n],[contenteditable="true"]';

function lookup(t){
  let out=AR[t];
  if(out===undefined){for(const [re,fn] of AR_PATTERNS){const m=t.match(re);if(m){out=fn(m);break}}}
  return out;
}
export function tr(text){
  if(!text)return text;
  const t=text.replace(/\s+/g,' ').trim();
  if(!t)return text;
  let out=lookup(t);
  if(out===undefined){
    // Try again without edge separators like "· ", "(", ":" so split text nodes still translate.
    const m=t.match(/^([·•\-–—(:\s]*)(.*?)([·•\-–—):.,\s]*)$/);
    if(m&&m[2]&&m[2]!==t){const core=lookup(m[2]);if(core!==undefined)out=m[1]+core+m[3];}
  }
  if(out===undefined)return text;
  const lead=text.match(/^\s*/)[0],tail=text.match(/\s*$/)[0];
  return lead+out+tail;
}

function translateNode(node){
  if(node.nodeType===3){
    const p=node.parentElement;
    if(!p||p.closest(SKIP))return;
    const v=node.nodeValue;const n=tr(v);
    if(n!==v)node.nodeValue=n;
    return;
  }
  if(node.nodeType!==1)return;
  if(node.closest(SKIP))return;
  for(const a of ATTRS){
    if(node.hasAttribute(a)){const v=node.getAttribute(a);const n=tr(v);if(n!==v)node.setAttribute(a,n)}
  }
  if(node.tagName==='INPUT'&&/^(button|submit)$/i.test(node.type)&&node.value){const n=tr(node.value);if(n!==node.value)node.value=n}
  if(node.tagName==='OPTION'&&node.firstChild&&node.firstChild.nodeType===3)return translateNode(node.firstChild);
  const w=document.createTreeWalker(node,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT);
  let c=w.nextNode();
  while(c){
    if(c.nodeType===3)translateNode(c);
    else if(c.matches(SKIP)){/* skip subtree attrs only; text handled via closest */}
    else for(const a of ATTRS){if(c.hasAttribute(a)){const v=c.getAttribute(a);const n=tr(v);if(n!==v)c.setAttribute(a,n)}}
    c=w.nextNode();
  }
}

let started=false;
export function startI18n(){
  const ar=isRTL();
  document.documentElement.lang=ar?'ar':'en';
  document.documentElement.dir=ar?'rtl':'ltr';
  if(!ar||started)return;
  started=true;
  document.title=tr(document.title);
  const run=()=>translateNode(document.body);
  run();
  new MutationObserver(list=>{
    for(const m of list){
      if(m.type==='characterData')translateNode(m.target);
      else if(m.type==='attributes')translateNode(m.target);
      else m.addedNodes.forEach(translateNode);
    }
  }).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:ATTRS});
}
