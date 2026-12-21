(()=>{
'use strict';
const $=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s));
// A single, locally hosted player for both ways into the introduction.
const reel=$('#cinema'),film=$('#hello'),exitFilm=$('.film-close'),backup=$('.backup');
let caller=null;
// The captions also work in a file:// preview, where Chrome blocks file-to-file text tracks.
if(location.protocol==='file:')film.querySelector('track').src='data:text/vtt;base64,V0VCVlRUCgowMDowMDowMS41MjAgLS0+IDAwOjAwOjA0LjMxOQpIZXksIHRoaXMgaXMgVGF5bG9yIGZyb20gQUkgRnJlZWxhbmNlciwKCjAwOjAwOjA0LjMxOSAtLT4gMDA6MDA6MDcuNDQwCmFuZCBJIGhhdGUgbWFraW5nIHRoZXNlIHZpZGVvcy4KCjAwOjAwOjA3LjQ0MCAtLT4gMDA6MDA6MDkuOTIwClVtLCBpdCdzIHJlYWxseSBoYXJkIHRvIGJlIGdlbnVpbmUKCjAwOjAwOjA5LjkyMCAtLT4gMDA6MDA6MTMuNTk5CmFuZCwgdWgsIG5vdCBiZSBsaWtlIGEgbWFya2V0aW5nIGd1eQphbmQganVzdOKApiBhIHdlaXJkIHZpYmUuCgowMDowMDoxMy41OTkgLS0+IDAwOjAwOjE3LjkyMApVbSwgYnV0IEkgd2FudGVkIHRvIHRlbGwgeW91CmFib3V0IEFJIEZyZWVsYW5jZXIuCgowMDowMDoxNy45MjAgLS0+IDAwOjAwOjIxLjQwMApBSSBGcmVlbGFuY2VyIGlzIG15IGF0dGVtcHQKCjAwOjAwOjIxLjQwMCAtLT4gMDA6MDA6MjQuMDgwCnRvIGhlbHAgdGhlIHdvcmxkIGJlbmVmaXQgZnJvbSBBSS4KCjAwOjAwOjI0LjA4MCAtLT4gMDA6MDA6MjcuMTE5Ck5vdywgcGVyc29uYWxseSBzcGVha2luZywKCjAwOjAwOjI3LjExOSAtLT4gMDA6MDA6MzAuNDAwCkkgdGhpbmsgYWxsIHRoaXMgQUkgc3R1ZmYKaXMgYmVpbmcga2luZCBvZgoKMDA6MDA6MzAuNDAwIC0tPiAwMDowMDozMy44NDAKZm9yY2VkIG9uIHRoZSBwdWJsaWMgYSBiaXQgdG9vIGZhc3QsCgowMDowMDozMy44NDAgLS0+IDAwOjAwOjM3LjEyMAphbmQgSSdtIGhvbmVzdGx5IG5vdCB3aWxkIGFib3V0CmEgbG90IG9mIHRoZXNlIEFJIGNvbXBhbmllcwoKMDA6MDA6MzcuMTIwIC0tPiAwMDowMDo0MC45NjAKYW5kIHRoZSBzb2NpYWwgaW1wYWN0cwp0aGF0IHRoZXkgYXJlIGhhdmluZy4KCjAwOjAwOjQwLjk2MCAtLT4gMDA6MDA6NDQuNjQwCkJ1dCB0aGVyZSBpcyBpbmNyZWRpYmxlIHNjaWVuY2UgaGVyZSwKCjAwOjAwOjQ0LjY0MCAtLT4gMDA6MDA6NDcuNjgwCmFuZCB5b3UgY2FuIGRvIHNvIG11Y2ggZ29vZAp3aXRoIHRoZSBzY2llbmNlLgoKMDA6MDA6NDcuNjgwIC0tPiAwMDowMDo1MC4yNDAKQW5kIEkgcmVhbGx5IHZpZXcgaXQKYXMgbXkgbWlzc2lvbiB0byB0cnkgYW5kCgowMDowMDo1MC4yNDAgLS0+IDAwOjAwOjU0LjI0MApoZWxwIHBlb3BsZSBkaWcgZGVlcCBhbmQgZmluZCB3aGF0IGNhbgpyZWFsbHkgbW92ZSB0aGUgbmVlZGxlIGZvciB0aGVtLgoKMDA6MDA6NTQuMjQwIC0tPiAwMDowMDo1Ny4yNDAKWW91IGtub3csIGl0J3Mgbm90IGVhc3kuClRoZXJlJ3MgYSBtaWxsaW9uIHRoaW5ncyBnb2luZyBvbi4KCjAwOjAwOjU3LjI0MCAtLT4gMDA6MDE6MDEuMjAwCkkgZG9uJ3QgdGhpbmsgdGhlIHdvcmxkIGhhcyBldmVyCmJlZW4gY2hhbmdpbmcgdGhpcyBmYXN0LgoKMDA6MDE6MDEuMjAwIC0tPiAwMDowMTowMy40NDAKSSBkb24ndCB0aGluayBwZW9wbGUgbGlrZSBpdC4KCjAwOjAxOjAzLjQ0MCAtLT4gMDA6MDE6MDYuMjAwCkknbSBnb2luZyB0byBkbyB3aGF0IEkgY2FuCnRvIGhlbHAsIHRob3VnaC4KDQo=';

function finished(){
 film.pause();if(reel.open)reel.close()
}
function playIntro(e){
 window.stopTour?.();window.closeNavigation?.();caller=e.currentTarget;
 reel.showModal();
 film.focus({preventScroll:true});
 if(film.ended)film.currentTime=0;
 if(film.error)film.load();
 backup.hidden=true;
 film.play().catch(err=>{
   if(reel.open&&err.name!=='AbortError'&&err.name!=='NotAllowedError')backup.hidden=false;
 });
}
all('[data-play-intro]').forEach(link=>link.onclick=playIntro);
exitFilm.onclick=finished;
reel.addEventListener('cancel',()=>film.pause());
reel.addEventListener('close',()=>{
 if(reel.open)return;film.pause();
 caller?.focus({preventScroll:true});caller=null;
 window.repaintFlight?.();
});
reel.addEventListener('click',e=>{if(e.target===reel)finished()});
film.addEventListener('ended',finished);
film.addEventListener('error',()=>{if(reel.open)backup.hidden=false});


})();