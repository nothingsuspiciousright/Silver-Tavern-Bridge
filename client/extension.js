// Optional SillyTavern UI shortcut. The paired server plugin performs all IO.
function mount(){
 const host=document.getElementById('extensions_settings2')||document.getElementById('extensions_settings');
 if(!host||document.getElementById('silver-tavern-bridge-shortcut'))return;
 const section=document.createElement('div');section.id='silver-tavern-bridge-shortcut';section.className='inline-drawer';
 const header=document.createElement('div');header.className='inline-drawer-toggle inline-drawer-header';const title=document.createElement('b');title.textContent='✦ Silver Tavern Bridge';const icon=document.createElement('div');icon.className='inline-drawer-icon fa-solid fa-circle-chevron-down down';header.append(title,icon);
 const content=document.createElement('div');content.className='inline-drawer-content';const note=document.createElement('p');note.textContent='Перенос выбранных данных текущего профиля в Silver Grimoire по QR. Требуется установленный server plugin.';const link=document.createElement('a');link.className='menu_button';link.href='/api/plugins/silver-tavern-bridge/';link.target='_blank';link.rel='noopener';link.textContent='Открыть перенос по Wi-Fi';content.append(note,link);section.append(header,content);host.append(section);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
