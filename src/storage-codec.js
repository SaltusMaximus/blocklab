// Lossless local-storage encoding. Portable project exports remain ordinary JSON.
const ENCODING = 'blocklab-lzw16-v1';
const LIMIT = 128 * 1024 * 1024;
const checksum = bytes => {let n=2166136261;for(const b of bytes)n=Math.imul(n^b,16777619);return (n>>>0).toString(16)};
function toBase64(bytes){let s='';for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(s)}
function fromBase64(s){const raw=atob(s),bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);return bytes}
export function encodeStoredJSON(text){
 if(text.length<256000)return text;
 const bytes=new TextEncoder().encode(text),dictionary=new Map(),codes=[];let next=256,word='';
 for(const b of bytes){const c=String.fromCharCode(b),both=word+c;if(both.length===1||dictionary.has(both)){word=both;continue}codes.push(word.length===1?word.charCodeAt(0):dictionary.get(word));if(next<65536)dictionary.set(both,next++);word=c}
 if(word)codes.push(word.length===1?word.charCodeAt(0):dictionary.get(word));
 const packed=new Uint8Array(codes.length*2);for(let i=0;i<codes.length;i++){packed[i*2]=codes[i]>>>8;packed[i*2+1]=codes[i]&255}
 const encoded=JSON.stringify({storageEncoding:ENCODING,byteLength:bytes.length,textLength:text.length,checksum:checksum(bytes),data:toBase64(packed)});
 return encoded.length<text.length?encoded:text;
}
export function decodeStoredJSON(raw){
 const envelope=JSON.parse(raw);if(envelope?.storageEncoding!==ENCODING)return envelope;
 const expected=envelope.byteLength;if(!Number.isInteger(expected)||expected<1||expected>LIMIT||!Number.isInteger(envelope.textLength)||typeof envelope.data!=='string')throw Error('Invalid compressed project envelope.');
 const packed=fromBase64(envelope.data);if(!packed.length||packed.length%2)throw Error('Truncated compressed project.');
 const dictionary=Array.from({length:256},(_,i)=>String.fromCharCode(i)),bytes=new Uint8Array(expected);let offset=0,previous='';
 for(let i=0;i<packed.length;i+=2){const code=(packed[i]<<8)|packed[i+1];let word=dictionary[code];if(word===undefined&&previous&&code===dictionary.length&&dictionary.length<65536)word=previous+previous[0];if(word===undefined||offset+word.length>expected)throw Error('Invalid compressed project code.');for(let j=0;j<word.length;j++)bytes[offset++]=word.charCodeAt(j);if(previous&&dictionary.length<65536)dictionary.push(previous+word[0]);previous=word}
 if(offset!==expected||checksum(bytes)!==envelope.checksum)throw Error('Compressed project integrity check failed.');
 const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);if(text.length!==envelope.textLength)throw Error('Compressed project length check failed.');return JSON.parse(text);
}
