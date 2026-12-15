(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const day = (offset=1) => { const d=new Date(); d.setUTCDate(d.getUTCDate()-offset); return d.toISOString().slice(0,10); };
  const state = { map:null, active:'visible', marker:null, stormMarkers:[], selected:null, lastWeather:null, gibsDate:day(1), radarFrame:null, radarFrames:[], radarIndex:0, radarTimer:0, satelliteFrames:[], satelliteIndex:0, windFrames:[], windIndex:0, windModel:'gfs', exptechApi:'https://api.core-tnn1.exptech.dev', exptechStatic:'https://static.core-tnn1.exptech.dev' };
  const layerInfo = {
    visible:{label:'HIMAWARI-9 TRUE COLOR',type:'satellite',channel:'truecolor',title:'JMA Himawari-9 true-colour imagery'},
    infrared:{label:'HIMAWARI-9 INFRARED',type:'satellite',channel:'13',style:'jma',title:'Himawari-9 AHI channel 13 infrared'},
    'water-vapor':{label:'HIMAWARI-9 WATER VAPOUR',type:'satellite',channel:'watervapor',title:'Himawari-9 water vapour imagery'},
    'cloud-top':{label:'CLOUD TOP',type:'satellite',channel:'cloudtop',title:'NOAA cloud-top temperature retrieval from Himawari-9'},
    rainfall:{label:'RAINFALL RADAR',type:'radar',title:'RainViewer past radar observations'},
    wind:{label:'GLOBAL WIND FORECAST',type:'windtiles',title:'NOAA GFS / ECMWF 10 m wind forecast'},
    temperature:{label:'TEMPERATURE FIELD',type:'grid',title:'Open-Meteo 2 m air temperature model grid'},
    pressure:{label:'PRESSURE FIELD',type:'grid',title:'Open-Meteo mean sea-level pressure model grid'},
    cyclones:{label:'CYCLONES',type:'feed',title:'GDACS tropical cyclone events'},
    'cloud-motion':{label:'CLOUD MOTION',type:'info',title:'Derived satellite motion vectors'},
    lightning:{label:'LIGHTNING',type:'info',title:'Regional lightning satellite observations'},
    alerts:{label:'WEATHER ALERTS',type:'info',title:'Official national alert feeds'},
    ocean:{label:'OCEAN',type:'marine',title:'Ocean model sample at selected coordinates'}
  };
  function setStatus(id,text){const el=$(id);if(el)el.textContent=text;}
  const layerPages={
    visible:{title:'Satellite Visible',description:'Global daily NASA VIIRS true-colour imagery with higher-frequency Himawari-9 scenes across Asia-Pacific.'},
    infrared:{title:'Infrared Satellite',description:'Himawari-9 infrared channel 13 imagery for cloud-top and atmospheric temperature patterns.'},
    'water-vapor':{title:'Water Vapour',description:'Himawari-9 water-vapour imagery for upper-atmosphere moisture patterns.'},
    'cloud-top':{title:'Cloud Top',description:'Satellite-derived cloud-top temperature view. Coverage depends on the source imagery.'},
    'cloud-motion':{title:'Cloud Motion',description:'Cloud-motion analysis is not yet connected to a live processing feed; no motion data is fabricated.'},
    rainfall:{title:'Rainfall Radar',description:'Recent RainViewer radar frames where participating radar networks provide coverage.'},
    wind:{title:'Global Wind',description:'NOAA GFS or ECMWF global 10-metre wind forecast tiles with a time slider.'},
    temperature:{title:'Temperature',description:'Open-Meteo 2-metre temperature model samples interpolated over the visible map extent.'},
    pressure:{title:'Atmospheric Pressure',description:'Open-Meteo mean sea-level pressure model samples interpolated over the visible map extent.'},
    cyclones:{title:'Tropical Cyclones',description:'GDACS tropical cyclone event locations and event details.'},
    lightning:{title:'Lightning',description:'Lightning observations have regional satellite coverage; a uniform global live feed is not available here.'},
    alerts:{title:'Weather Alerts',description:'Hazard information and official alert guidance. Confirm warnings with the national meteorological authority.'},
    ocean:{title:'Ocean Conditions',description:'Select a point over water to request sea-surface temperature and wave model values.'}
  };
  function clock(){const d=new Date();$('utc-clock').textContent=d.toISOString().slice(11,19);$('utc-date').textContent=d.toISOString().slice(0,10)+' UTC';}
  clock();setInterval(clock,1000);
  function initMap(){
    if(!window.maplibregl){$('map-loading').innerHTML='<b>Map library could not load</b><small>Check your connection and reload this page.</small>';return;}
    const style={version:8,sources:{osm:{type:'raster',tiles:['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],tileSize:256,attribution:'© OpenStreetMap contributors'}},layers:[{id:'osm-base',type:'raster',source:'osm',minzoom:0,maxzoom:19}]};
    state.map=new maplibregl.Map({container:'weather-map',style,center:[82,10],zoom:3,minZoom:1,maxZoom:9,renderWorldCopies:true,attributionControl:false});
    state.map.addControl(new maplibregl.NavigationControl({showCompass:true}), 'top-right');
    state.map.addControl(new maplibregl.AttributionControl({compact:true}),'bottom-right');
    state.map.on('load',()=>{ $('map-loading').classList.add('hidden'); addGlobalSatelliteBase(); loadExpTechSatellite('visible'); updateZoom(); });
    state.map.on('zoom',updateZoom);
    state.map.on('moveend',()=>{if(['temperature','pressure'].includes(state.active))loadGridLayer(state.active);});
    state.map.on('click',e=>selectPoint(e.lngLat.lat,e.lngLat.lng));
    state.map.on('error',e=>{if(e?.sourceId==='exptech-satellite')setStatus('gibs-status','TILE ERROR');if(e?.sourceId==='exptech-wind')setStatus('wind-tile-status','TILE ERROR');if(e?.sourceId==='gibs-overlay')setStatus('gibs-status','CHECK FEED');if(e?.sourceId==='rainfall-radar')setStatus('radar-status','CHECK FEED');});
  }
  function updateZoom(){if(state.map)$('zoom-readout').textContent='ZOOM '+state.map.getZoom().toFixed(1);}
  // Global daily satellite context beneath the higher-frequency regional Himawari scene.
  function addGlobalSatelliteBase(){
    if(!state.map||state.map.getSource('nasa-global-satellite'))return;
    const date=day(1);
    const url='https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_SNPP_CorrectedReflectance_TrueColor/default/'+date+'/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg';
    state.map.addSource('nasa-global-satellite',{type:'raster',tiles:[url],tileSize:256,minzoom:0,maxzoom:9,attribution:'NASA VIIRS SNPP · NASA GIBS'});
    state.map.addLayer({id:'nasa-global-satellite',type:'raster',source:'nasa-global-satellite',paint:{'raster-opacity':1,'raster-fade-duration':200}});
    setStatus('gibs-status','GLOBAL DAILY + HIMAWARI');
  }
  function decodeDeltaTimes(list){const out=[];for(let i=0;i<(list||[]).length;i++)out.push(i===0?list[i]:out[i-1]+list[i]);return out;}
  async function fetchExpTech(path){
    const nodes=[
      {api:'https://api.core-tnn1.exptech.dev',static:'https://static.core-tnn1.exptech.dev'},
      {api:'https://api.core-tyo1.exptech.dev',static:'https://static.core-tyo1.exptech.dev'}
    ];
    let last;
    for(const node of nodes){try{const response=await fetch(node.api+path,{cache:'no-store'});if(!response.ok)throw new Error('HTTP '+response.status);const data=await response.json();state.exptechApi=node.api;state.exptechStatic=node.static;return data;}catch(error){last=error;}}
    throw last||new Error('ExpTech public endpoints unavailable');
  }
  function removeWeatherRaster(id){if(state.map?.getLayer(id))state.map.removeLayer(id);if(state.map?.getSource(id))state.map.removeSource(id);}
  function setTimelineLabel(title,stamp){document.querySelector('.timeline-top b').textContent=title;$('imagery-date-label').textContent=stamp;}
  function showSatelliteFrame(index){
    if(!state.map||!state.satelliteFrames.length)return;
    state.satelliteIndex=Math.max(0,Math.min(state.satelliteFrames.length-1,index));
    const frame=state.satelliteFrames[state.satelliteIndex],info=layerInfo[state.active];
    removeWeatherRaster('exptech-satellite');
    if(state.map.getLayer('nasa-global-satellite'))state.map.setLayoutProperty('nasa-global-satellite','visibility',state.active==='visible'?'visible':'none');
    const style=info.style||'normal',url=state.exptechStatic+'/api/v2/tiles/satellite/'+info.channel+'/'+style+'/'+frame+'/{z}/{x}/{y}.webp';
    state.map.addSource('exptech-satellite',{type:'raster',tiles:[url],tileSize:256,minzoom:0,maxzoom:11,attribution:'JMA Himawari-9 via NOAA Open Data · ExpTech Studio'});
    state.map.addLayer({id:'exptech-satellite',type:'raster',source:'exptech-satellite',paint:{'raster-opacity':.88,'raster-fade-duration':150}});
    $('timeline-range').min='0';$('timeline-range').max=String(state.satelliteFrames.length-1);$('timeline-range').value=String(state.satelliteIndex);
    $('timeline-range').oninput=e=>{stopRadarPlayback();showSatelliteFrame(Number(e.target.value));};
    const stamp=new Date(frame*1000).toISOString().replace('T',' ').slice(0,16)+' UTC';
    setTimelineLabel('Himawari-9 · 10-minute imagery',stamp);
    $('map-footnote').textContent=info.title+' · scene '+stamp+' · JMA/NOAA Open Data, tiles by ExpTech. Satellite observation, not a forecast.';
  }
  function addNasaSatelliteFallback(key){
    const fallback={
      visible:{id:'MODIS_Terra_CorrectedReflectance_TrueColor',format:'jpg'},
      infrared:{id:'MODIS_Terra_Brightness_Temp_Band31_Day',format:'png'},
      'water-vapor':{id:'MODIS_Terra_Water_Vapor_5km_Day',format:'png'}
    }[key];
    if(!fallback)return false;
    removeWeatherRaster('exptech-satellite');
    const date=day(1),url='https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/'+fallback.id+'/default/'+date+'/GoogleMapsCompatible_Level9/{z}/{y}/{x}.'+fallback.format;
    state.map.addSource('nasa-satellite-fallback',{type:'raster',tiles:[url],tileSize:256,minzoom:0,maxzoom:9,attribution:'NASA GIBS / NASA EOSDIS'});
    state.map.addLayer({id:'nasa-satellite-fallback',type:'raster',source:'nasa-satellite-fallback',paint:{'raster-opacity':.78}});
    setStatus('gibs-status','NASA DAILY FALLBACK');
    $('map-footnote').textContent='Himawari-9 service unavailable. Showing NASA MODIS daily imagery instead · '+date+' · this is not live geostationary imagery.';
    return true;
  }
  async function loadExpTechSatellite(key){
    const info=layerInfo[key];if(!state.map||!info?.channel)return;
    stopRadarPlayback();$('imagery-date').style.display='none';$('wind-model-select').style.display='none';
    removeWeatherRaster('nasa-satellite-fallback');setStatus('gibs-status','LOADING');
    $('map-footnote').textContent='Loading latest Himawari-9 satellite scenes…';
    try{
      const list=await fetchExpTech('/api/v2/tiles/satellite/'+info.channel+'/list');
      const frames=decodeDeltaTimes(list);
      if(!frames.length)throw new Error('No recent satellite scenes are currently listed.');
      state.satelliteFrames=frames;
      showSatelliteFrame(frames.length-1);
      setStatus('gibs-status','LIVE SCENES OK');
      $('radar-play').onclick=()=>{
        if(state.radarTimer){stopRadarPlayback();return;}
        if(state.satelliteIndex>=frames.length-1)showSatelliteFrame(0);
        $('radar-play').textContent='Ⅱ Pause';
        state.radarTimer=setInterval(()=>{if(state.satelliteIndex>=frames.length-1){stopRadarPlayback();return;}showSatelliteFrame(state.satelliteIndex+1);},650);
      };
    }catch(error){
      if(!addNasaSatelliteFallback(key)){setStatus('gibs-status','UNAVAILABLE');$('map-footnote').textContent='Himawari-9 tile service unavailable: '+error.message+'. No live satellite image is available for this layer.';}
    }
  }
  async function loadExpTechWind(model='gfs'){
    if(!state.map)return;
    stopRadarPlayback();stopWindParticles();$('imagery-date').style.display='none';$('wind-model-select').style.display='';
    state.windModel=model;setStatus('wind-tile-status','LOADING');
    $('map-footnote').textContent='Loading global '+model.toUpperCase()+' wind forecast frames…';
    try{
      const list=await fetchExpTech('/api/v2/tiles/wind/'+model+'/list');
      if(!Array.isArray(list)||!list.length)throw new Error('No '+model.toUpperCase()+' forecast frames are currently available.');
      state.windFrames=list;const now=Math.floor(Date.now()/1000);state.windIndex=list.reduce((best,item,i)=>Math.abs(item.t-now)<Math.abs(list[best].t-now)?i:best,0);
      showWindFrame(state.windIndex);
      setStatus('wind-tile-status',model.toUpperCase()+' READY');
      $('radar-play').onclick=()=>{
        if(state.radarTimer){stopRadarPlayback();return;}
        if(state.windIndex>=state.windFrames.length-1)showWindFrame(0);
        $('radar-play').textContent='Ⅱ Pause';
        state.radarTimer=setInterval(()=>{if(state.windIndex>=state.windFrames.length-1){stopRadarPlayback();return;}showWindFrame(state.windIndex+1);},650);
      };
    }catch(error){
      setStatus('wind-tile-status','UNAVAILABLE');
      $('map-footnote').textContent='Global '+model.toUpperCase()+' wind tiles unavailable: '+error.message+'. No interpolated substitute is displayed for the wind layer.';
    }
  }
  function showWindFrame(index){
    if(!state.map||!state.windFrames.length)return;
    state.windIndex=Math.max(0,Math.min(state.windFrames.length-1,index));
    const frame=state.windFrames[state.windIndex],model=state.windModel;
    removeWeatherRaster('exptech-wind');
    const url=state.exptechStatic+'/api/v2/tiles/wind/'+model+'/'+frame.c+'/'+frame.t+'/{z}/{x}/{y}.webp';
    state.map.addSource('exptech-wind',{type:'raster',tiles:[url],tileSize:256,minzoom:0,maxzoom:11,attribution:(model==='gfs'?'NOAA GFS':'ECMWF Open Data CC BY 4.0')+' · ExpTech Studio'});
    state.map.addLayer({id:'exptech-wind',type:'raster',source:'exptech-wind',paint:{'raster-opacity':.9,'raster-fade-duration':100}});
    $('timeline-range').min='0';$('timeline-range').max=String(state.windFrames.length-1);$('timeline-range').value=String(state.windIndex);
    $('timeline-range').oninput=e=>{stopRadarPlayback();showWindFrame(Number(e.target.value));};
    const stamp=new Date(frame.t*1000).toISOString().replace('T',' ').slice(0,16)+' UTC';
    setTimelineLabel(model.toUpperCase()+' forecast timeline',stamp);
    $('map-footnote').textContent='10 m wind speed forecast · '+model.toUpperCase()+' · valid '+stamp+' · 0.25° model grid · forecast, not live observation. Source: '+(model==='gfs'?'NOAA GFS':'ECMWF Open Data')+', tiles by ExpTech.';
  }
  $('wind-model-select').addEventListener('change',e=>{if(state.active==='wind')loadExpTechWind(e.target.value);});
  function setActive(key,syncRoute=true){
    if(!layerInfo[key])key='visible';
    state.active=key;const info=layerInfo[key];$('active-layer-label').textContent=info.label;
    const page=layerPages[key]||{title:info.label,description:info.title};
    $('layer-page-title').textContent=page.title;$('layer-page-description').textContent=page.description;
    $('layer-page-route').textContent='/weather/#'+key;
    document.title=page.title+' | Global Weather Intelligence';
    if(syncRoute&&location.hash!=='#'+key)history.pushState({layer:key},'', '#'+key);
    document.querySelectorAll('.metric').forEach(el=>el.classList.remove('focused'));
    const focusMap={wind:'metric-wind',temperature:'metric-temp',pressure:'metric-pressure',ocean:'metric-sea'};
    if(focusMap[key])$(focusMap[key]).closest('.metric,.ocean-row')?.classList.add('focused');
    document.querySelectorAll('.layer').forEach(b=>{const active=b.dataset.layer===key;b.classList.toggle('active',active);const s=b.querySelector('.layer-state');if(s)s.textContent=active?(info.type==='info'?'INFO':'ON'):'OFF';});
    if(key!=='rainfall'){stopRadarPlayback();if(state.map?.getLayer('rainfall-radar'))state.map.setLayoutProperty('rainfall-radar','visibility','none');}
    if(key!=='wind'&&state.map?.getLayer('weather-grid-raster'))state.map.setLayoutProperty('weather-grid-raster','visibility','none');
    if(key!=='wind')removeWeatherRaster('exptech-wind');if(!['visible','infrared','water-vapor','cloud-top'].includes(key)){removeWeatherRaster('exptech-satellite');removeWeatherRaster('nasa-satellite-fallback');}
    if(!['wind','temperature','pressure'].includes(key)){stopWindParticles();if(state.map?.getLayer('weather-grid-raster'))state.map.setLayoutProperty('weather-grid-raster','visibility','none');}
    if(key==='rainfall'){stopWindParticles();$('imagery-date').style.display='none';$('wind-model-select').style.display='none';loadRainRadar();return;}
    if(info.type==='windtiles'){loadExpTechWind($('wind-model-select').value||'gfs');return;}
    if(info.type==='satellite'){loadExpTechSatellite(key);return;}
    if(info.type==='grid'){ $('wind-model-select').style.display='none';loadGridLayer(key);return;}
    if(info.type==='gibs'){stopWindParticles();$('imagery-date').style.display='';$('wind-model-select').style.display='none';document.querySelector('.timeline-top').querySelector('b').textContent='Satellite imagery date';$('timeline-range').oninput=e=>{const offset=7-Number(e.target.value);state.gibsDate=day(offset);$('imagery-date').value=state.gibsDate;$('imagery-date-label').textContent='Selected date · '+state.gibsDate;addGibsLayer(key);};addGibsLayer(key);return;}
    if(state.map?.getLayer('gibs-overlay'))state.map.setLayoutProperty('gibs-overlay','visibility','none');
    if(info.type==='feed'){stopWindParticles();$('wind-model-select').style.display='none';loadCyclones();$('map-footnote').textContent='GDACS event feed. Event availability and update intervals are controlled by the source.';return;}
    if(info.type==='point'||info.type==='marine'){$('wind-model-select').style.display='none';if(state.selected)loadPointData(state.selected.lat,state.selected.lon);else $('map-footnote').textContent='Tap or click anywhere on the map to load '+info.title.toLowerCase()+'. The selected layer value will be highlighted in the inspector.';return;}
    if(key==='alerts'){stopWindParticles();$('wind-model-select').style.display='none';$('map-footnote').textContent='Global hazard bulletins are linked through GDACS. National weather warnings are not yet aggregated in this page; confirm with your official meteorological authority.';return;}
    if(key==='lightning'){stopWindParticles();$('wind-model-select').style.display='none';$('map-footnote').textContent='Lightning observations are regional: GOES GLM covers the Americas and MTG LI covers Europe/Africa. No single free feed provides uniform real-time global coverage.';return;}
    if(key==='cloud-motion'){stopWindParticles();$('wind-model-select').style.display='none';$('map-footnote').textContent='Cloud-motion vectors require sequential satellite images and optical-flow processing. This layer is identified but not presented as live until that processing service is deployed.';}
  }
  document.querySelectorAll('.layer').forEach(b=>b.addEventListener('click',()=>setActive(b.dataset.layer,true)));
  function syncLayerRoute(){const key=location.hash.replace(/^#/, '').replace(/^layer=/,'');setActive(layerInfo[key]?key:'visible',false);}
  window.addEventListener('hashchange',syncLayerRoute);
  window.addEventListener('popstate',syncLayerRoute);
  syncLayerRoute();
  $('radar-play').onclick=()=>{};
  let fieldCanvas=null, fieldParticles=[], fieldAnimation=0, fieldGrid=[], windResizeHandler=null;
  function stopWindParticles(){
    if(fieldAnimation)cancelAnimationFrame(fieldAnimation);
    fieldAnimation=0;fieldParticles=[];
    if(windResizeHandler&&state.map){state.map.off('resize',windResizeHandler);windResizeHandler=null;}
    if(fieldCanvas){fieldCanvas.remove();fieldCanvas=null;}
  }
  function startWindParticles(){
    stopWindParticles();
    if(!state.map||!fieldGrid.length)return;
    const host=state.map.getCanvasContainer();
    fieldCanvas=document.createElement('canvas');
    fieldCanvas.className='wind-particle-canvas';
    fieldCanvas.setAttribute('aria-hidden','true');
    host.appendChild(fieldCanvas);
    const ctx=fieldCanvas.getContext('2d');
    const resize=()=>{const r=host.getBoundingClientRect(),d=Math.min(2,window.devicePixelRatio||1);fieldCanvas.width=Math.round(r.width*d);fieldCanvas.height=Math.round(r.height*d);fieldCanvas.style.width=r.width+'px';fieldCanvas.style.height=r.height+'px';ctx.setTransform(d,0,0,d,0,0);fieldParticles=Array.from({length:Math.min(520,Math.round(r.width*r.height/1500))},()=>({x:Math.random()*r.width,y:Math.random()*r.height,age:Math.random()*90}));};
    resize();
    const nearest=(lng,lat)=>{let best=null,dist=Infinity;for(const p of fieldGrid){const d=(p.lon-lng)**2*Math.cos(lat*Math.PI/180)**2+(p.lat-lat)**2;if(d<dist){dist=d;best=p;}}return best;};
    const draw=()=>{
      if(!fieldCanvas||state.active!=='wind')return;
      const w=fieldCanvas.clientWidth,h=fieldCanvas.clientHeight;
      ctx.globalCompositeOperation='destination-in';ctx.fillStyle='rgba(0,0,0,.90)';ctx.fillRect(0,0,w,h);ctx.globalCompositeOperation='source-over';
      for(const p of fieldParticles){
        const ll=state.map.unproject([p.x,p.y]),v=nearest(ll.lng,ll.lat);
        if(!v||!Number.isFinite(v.direction)||!Number.isFinite(v.value)){p.age=100;}
        else{
          const angle=(v.direction+180)*Math.PI/180,velocity=Math.max(0.7,Math.min(3.2,v.value/22));
          ctx.beginPath();ctx.moveTo(p.x,p.y);p.x+=Math.sin(angle)*velocity;p.y-=Math.cos(angle)*velocity;ctx.lineTo(p.x,p.y);
          ctx.strokeStyle='rgba(235,249,255,.62)';ctx.lineWidth=1.15;ctx.stroke();p.age++;
        }
        if(p.age>95||p.x<0||p.x>w||p.y<0||p.y>h){p.x=Math.random()*w;p.y=Math.random()*h;p.age=0;}
      }
      fieldAnimation=requestAnimationFrame(draw);
    };
    windResizeHandler=resize;state.map.on('resize',windResizeHandler);
    draw();
  }
  async function loadGridLayer(key){
    if(!state.map)return;
    const config={
      wind:{variable:'wind_speed_10m,wind_direction_10m',label:'10 m wind',unit:' km/h',min:0,max:80,colors:['#d9f7ff','#65b9ff','#3867d6','#7d42a6','#e24c72']},
      temperature:{variable:'temperature_2m',label:'2 m air temperature',unit:' °C',min:-20,max:40,colors:['#5269d9','#52b8e8','#71d6a2','#f1d66b','#e56b45']},
      pressure:{variable:'pressure_msl',label:'Mean sea-level pressure',unit:' hPa',min:960,max:1040,colors:['#6550a6','#4f9bd6','#68c6a4','#e5ce65','#d66b54']}
    }[key];
    if(!config)return;
    stopWindParticles();
    setStatus('weather-status','GRID LOADING');
    $('map-footnote').textContent='Loading a model grid for the visible map. The smooth field is interpolated between forecast-model grid samples, not station observations.';
    try{
      const b=state.map.getBounds(),z=state.map.getZoom();
      const west=Math.max(-179,b.getWest()),east=Math.min(179,b.getEast());
      const south=Math.max(-75,b.getSouth()),north=Math.min(75,b.getNorth());
      const cols=10,rows=9,points=[];
      for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
        points.push({lat:south+(north-south)*y/(rows-1),lon:west+(east-west)*x/(cols-1)});
      }
      const q=new URLSearchParams({latitude:points.map(p=>p.lat.toFixed(3)).join(','),longitude:points.map(p=>p.lon.toFixed(3)).join(','),current:config.variable,wind_speed_unit:'kmh',timezone:'UTC',forecast_days:'1'});
      const response=await fetch('https://api.open-meteo.com/v1/forecast?'+q.toString(),{cache:'no-store'});
      if(!response.ok)throw new Error('Open-Meteo returned HTTP '+response.status);
      const raw=await response.json(),rowsData=Array.isArray(raw)?raw:[raw];
      if(rowsData.length!==points.length)throw new Error('Incomplete model grid response.');
      const samples=rowsData.map((r,i)=>({lat:points[i].lat,lon:points[i].lon,value:Number(r.current?.[config.variable.split(',')[0]]),direction:Number(r.current?.wind_direction_10m)})).filter(p=>Number.isFinite(p.value));
      if(samples.length!==points.length)throw new Error('The model returned missing grid cells; refusing to interpolate incomplete data.');
      fieldGrid=samples;
      const canvas=document.createElement('canvas'),w=512,h=512;canvas.width=w;canvas.height=h;
      const cx=canvas.getContext('2d'),img=cx.createImageData(w,h);
      const rgba=config.colors.map(hex=>[parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16)]);
      for(let py=0;py<h;py++)for(let px=0;px<w;px++){
        const gx=px/(w-1)*(cols-1),gy=(1-py/(h-1))*(rows-1),x0=Math.min(cols-2,Math.floor(gx)),y0=Math.min(rows-2,Math.floor(gy)),fx=gx-x0,fy=gy-y0;
        const a=samples[y0*cols+x0]?.value??samples[0].value,b=samples[y0*cols+x0+1]?.value??a,c=samples[(y0+1)*cols+x0]?.value??a,d=samples[(y0+1)*cols+x0+1]?.value??a;
        const value=(a*(1-fx)+b*fx)*(1-fy)+(c*(1-fx)+d*fx)*fy;
        const t=Math.max(0,Math.min(1,(value-config.min)/(config.max-config.min)))*(rgba.length-1),idx=Math.min(rgba.length-2,Math.floor(t)),f=t-idx;
        const off=(py*w+px)*4;img.data[off]=rgba[idx][0]*(1-f)+rgba[idx+1][0]*f;img.data[off+1]=rgba[idx][1]*(1-f)+rgba[idx+1][1]*f;img.data[off+2]=rgba[idx][2]*(1-f)+rgba[idx+1][2]*f;img.data[off+3]=150;
      }
      cx.putImageData(img,0,0);
      if(state.map.getLayer('weather-grid-raster'))state.map.removeLayer('weather-grid-raster');
      if(state.map.getSource('weather-grid-raster'))state.map.removeSource('weather-grid-raster');
      state.map.addSource('weather-grid-raster',{type:'image',url:canvas.toDataURL('image/png'),coordinates:[[west,north],[east,north],[east,south],[west,south]]});
      state.map.addLayer({id:'weather-grid-raster',type:'raster',source:'weather-grid-raster',paint:{'raster-opacity':.82,'raster-resampling':'linear','raster-fade-duration':250}});
      setStatus('weather-status','MODEL GRID OK');
      const times=rowsData[0]?.current?.time||'time unavailable';
      $('map-footnote').textContent=config.label+' · interpolated from '+samples.length+' Open-Meteo model samples · valid '+times+' UTC · colour scale '+config.min+' to '+config.max+config.unit+'. Model analysis, not direct observation.';
      if(key==='wind')startWindParticles();
    }catch(error){
      setStatus('weather-status','GRID ERROR');
      $('map-footnote').textContent='Could not build the '+config.label+' field: '+error.message+'. No synthetic data is displayed.';
    }
  }
  function stopRadarPlayback(){if(state.radarTimer){clearInterval(state.radarTimer);state.radarTimer=0;}const b=$('radar-play');if(b)b.textContent='▶ Play';}
  function showRadarFrame(index){
    if(!state.map||!state.radarFrames.length)return;
    state.radarIndex=Math.max(0,Math.min(state.radarFrames.length-1,index));
    const frame=state.radarFrames[state.radarIndex],id='rainfall-radar';
    if(state.map.getLayer(id))state.map.removeLayer(id);
    if(state.map.getSource(id))state.map.removeSource(id);
    const tileUrl=state.radarHost+frame.path+'/256/{z}/{x}/{y}/2/1_1.png';
    state.map.addSource(id,{type:'raster',tiles:[tileUrl],tileSize:256,minzoom:0,maxzoom:7,attribution:'Weather data © RainViewer'});
    state.map.addLayer({id,type:'raster',source:id,paint:{'raster-opacity':.84,'raster-fade-duration':80}});
    const slider=$('timeline-range');if(slider){slider.max=String(state.radarFrames.length-1);slider.value=String(state.radarIndex);}
    const stamp=new Date(frame.time*1000).toISOString().replace('T',' ').slice(0,16)+' UTC';
    $('imagery-date-label').textContent='Radar frame generated · '+stamp;
    $('map-footnote').textContent='RainViewer past radar composite · '+stamp+'. Frames are historical observations; transparent areas indicate missing radar coverage, not necessarily no rain.';
  }
  async function loadRainRadar(){
    if(!state.map)return;
    stopRadarPlayback();setStatus('radar-status','LOADING');
    $('map-footnote').textContent='Loading available historical radar frames…';
    try{
      const response=await fetch('https://api.rainviewer.com/public/weather-maps.json',{cache:'no-store'});
      if(!response.ok)throw new Error('Radar index returned HTTP '+response.status);
      const manifest=await response.json(),frames=manifest.radar?.past||[];
      if(!manifest.host||!frames.length)throw new Error('No recent radar frames are available.');
      state.radarHost=manifest.host;state.radarFrames=frames;state.radarIndex=frames.length-1;
      showRadarFrame(state.radarIndex);setStatus('radar-status','PAST FRAMES OK');
      document.querySelector('.timeline-top').querySelector('b').textContent='Radar timeline';
      $('timeline-range').min='0';$('timeline-range').max=String(frames.length-1);$('timeline-range').value=String(state.radarIndex);
      $('timeline-range').oninput=e=>{stopRadarPlayback();showRadarFrame(Number(e.target.value));};
      $('imagery-date').style.display='none';
      if($('radar-play'))$('radar-play').onclick=()=>{
        if(state.radarTimer){stopRadarPlayback();return;}
        if(state.radarIndex>=frames.length-1)showRadarFrame(0);
        $('radar-play').textContent='Ⅱ Pause';
        state.radarTimer=setInterval(()=>{if(state.radarIndex>=frames.length-1){stopRadarPlayback();return;}showRadarFrame(state.radarIndex+1);},650);
      };
    }catch(error){
      setStatus('radar-status','UNAVAILABLE');
      $('map-footnote').textContent='Radar frames unavailable: '+error.message+'. No radar overlay is shown.';
    }
  }
  function selectPoint(lat,lon){
    state.selected={lat,lon};const ll=lon.toFixed(3)+', '+lat.toFixed(3);
    $('coordinates').textContent='LAT '+lat.toFixed(3)+'° · LON '+lon.toFixed(3)+'°';
    $('location-name').textContent='Selected map point';
    if(state.marker)state.marker.remove();
    const node=document.createElement('div');node.className='user-marker';
    state.marker=new maplibregl.Marker({element:node}).setLngLat([lon,lat]).addTo(state.map);
    $('weather-state').textContent='Requesting model data for '+ll+'…';
    loadPointData(lat,lon);
  }
  const fmt=(v,unit='',digits=1)=>v===null||v===undefined||Number.isNaN(Number(v))?'—':Number(v).toFixed(digits)+unit;
  function direction(deg){if(deg===null||deg===undefined)return'—';return ['N','NE','E','SE','S','SW','W','NW'][Math.round(Number(deg)/45)%8]+' ('+Math.round(deg)+'°)';}
  async function loadPointData(lat,lon){
    const weatherUrl='https://api.open-meteo.com/v1/forecast?latitude='+lat+'&longitude='+lon+'&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,showers,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m&hourly=temperature_2m,precipitation_probability,precipitation&daily=temperature_2m_max,temperature_2m_min,weather_code&forecast_days=2&timezone=UTC';
    const marineUrl='https://marine-api.open-meteo.com/v1/marine?latitude='+lat+'&longitude='+lon+'&current=sea_surface_temperature,wave_height,wave_direction,wave_period&timezone=UTC';
    setStatus('weather-status','LOADING');
    try{
      const [wr,mr]=await Promise.allSettled([fetch(weatherUrl),fetch(marineUrl)]);
      if(wr.status!=='fulfilled'||!wr.value.ok)throw new Error('Weather model is temporarily unavailable.');
      const data=await wr.value.json();state.lastWeather=data;const c=data.current||{};
      $('metric-temp').textContent=fmt(c.temperature_2m,'°C');$('metric-feels').textContent=fmt(c.apparent_temperature,'°C');$('metric-wind').textContent=fmt(c.wind_speed_10m,' km/h');$('metric-wind-dir').textContent=direction(c.wind_direction_10m);$('metric-humidity').textContent=fmt(c.relative_humidity_2m,'%','0');$('metric-rain').textContent=fmt(c.precipitation,' mm');$('metric-pressure').textContent=fmt(c.pressure_msl,' hPa','0');
      const times=data.hourly?.time||[],temps=data.hourly?.temperature_2m||[],probs=data.hourly?.precipitation_probability||[];
      const now=Date.now();const indices=times.map((t,i)=>({t,i})).filter(x=>new Date(x.t+'Z').getTime()>=now).slice(0,4);
      $('forecast-row').innerHTML=indices.length?indices.map(x=>'<div class="forecast-day"><span>'+new Date(x.t+'Z').toISOString().slice(11,16)+' UTC</span><b>'+fmt(temps[x.i],'°')+'</b><span>Rain '+(probs[x.i]??'—')+'%</span></div>').join(''):'<span>Forecast values unavailable.</span>';
      setStatus('weather-status','OK');
      if(mr.status==='fulfilled'&&mr.value.ok){const marine=await mr.value.json();const m=marine.current||{};$('metric-sea').textContent=fmt(m.sea_surface_temperature,'°C');$('metric-wave').textContent=fmt(m.wave_height,' m');$('metric-wave-dir').textContent=direction(m.wave_direction)+' / '+fmt(m.wave_period,' s');}
      else{$('metric-sea').textContent='—';$('metric-wave').textContent='—';$('metric-wave-dir').textContent='No marine sample';}
      $('weather-state').textContent='Model sample received · '+(c.time||'UTC time unavailable')+' UTC. Values are model estimates, not local station measurements.';
      $('last-updated').textContent='Retrieved '+new Date().toISOString().replace('T',' ').slice(0,19)+' UTC · '+(data.timezone||'UTC');
    }catch(err){setStatus('weather-status','ERROR');$('weather-state').textContent=err.message+' Try again later or select another location.';}
  }
  async function loadCyclones(){
    setStatus('gdacs-status','LOADING');
    $('map-footnote').textContent='Loading tropical cyclone events from GDACS…';
    state.stormMarkers.forEach(m=>m.remove());state.stormMarkers=[];
    const since=new Date(Date.now()-7*86400000).toISOString().slice(0,10);
    const until=new Date().toISOString().slice(0,10);
    const urls=[
      'https://www.gdacs.org/gdacsapi/api/Events/geteventlist/MAP?eventtypes=TC',
      'https://www.gdacs.org/gdacsapi/api/Events/geteventlist/SEARCH?eventlist=TC&fromdate='+since+'&todate='+until
    ];
    let payload=null,lastError='';
    for(const url of urls){
      try{
        const response=await fetch(url,{cache:'no-store',headers:{Accept:'application/geo+json, application/json'}});
        if(!response.ok)throw new Error('GDACS HTTP '+response.status);
        const data=await response.json();
        if(Array.isArray(data)||Array.isArray(data?.features)||Array.isArray(data?.data?.features)){
          payload=data;break;
        }
        throw new Error('GDACS returned an unexpected data format');
      }catch(error){lastError=error.message||'Request failed';}
    }
    if(!payload){
      setStatus('gdacs-status','UNAVAILABLE');
      $('map-footnote').textContent='GDACS cyclone data could not be loaded ('+lastError+'). Check your connection or open gdacs.org.';
      return;
    }
    const features=Array.isArray(payload)?payload:(payload.features||payload.data?.features||[]);
    const read=(obj,...keys)=>{
      for(const key of keys){
        const found=Object.keys(obj||{}).find(k=>k.toLowerCase()===key.toLowerCase());
        if(found&&obj[found]!=null)return obj[found];
      }
      return null;
    };
    const validPair=pair=>Array.isArray(pair)&&pair.length>=2&&Number.isFinite(Number(pair[0]))&&Number.isFinite(Number(pair[1]))&&Math.abs(Number(pair[0]))<=180&&Math.abs(Number(pair[1]))<=90;
    const representativePoint=geometry=>{
      if(!geometry?.coordinates)return null;
      const c=geometry.coordinates;
      if(geometry.type==='Point')return validPair(c)?[Number(c[0]),Number(c[1])]:null;
      if(geometry.type==='LineString'){
        const p=[...c].reverse().find(validPair);return p?[Number(p[0]),Number(p[1])]:null;
      }
      if(geometry.type==='MultiLineString'){
        const line=[...c].reverse().find(x=>Array.isArray(x)&&x.some(validPair));
        const p=line&&[...line].reverse().find(validPair);return p?[Number(p[0]),Number(p[1])]:null;
      }
      let ring=null;
      if(geometry.type==='Polygon')ring=c?.[0];
      if(geometry.type==='MultiPolygon')ring=c?.[0]?.[0];
      if(Array.isArray(ring)){
        const pts=ring.filter(validPair);
        if(pts.length){return [pts.reduce((s,p)=>s+Number(p[0]),0)/pts.length,pts.reduce((s,p)=>s+Number(p[1]),0)/pts.length];}
      }
      if(geometry.type==='MultiPoint'){
        const p=c.find(validPair);return p?[Number(p[0]),Number(p[1])]:null;
      }
      return null;
    };
    let count=0;
    for(const feature of features){
      const p=feature.properties||feature.attributes||feature;
      const type=String(read(p,'eventtype','eventType','event_type','type','event')||'').toUpperCase();
      const title=String(read(p,'name','eventname','eventName','eventname_en','title','description')||'Tropical cyclone');
      if(type&&!['TC','TROPICAL CYCLONE','TROPICAL_CYCLONE'].includes(type)&&!type.includes('TROPICAL CYCLONE'))continue;
      if(!type&&!/tropical cyclone|hurricane|typhoon|cyclone/i.test(title))continue;
      let coords=representativePoint(feature.geometry);
      if(!coords){
        const lon=Number(read(p,'longitude','lon','x','lng')),lat=Number(read(p,'latitude','lat','y'));
        if(Number.isFinite(lon)&&Number.isFinite(lat)&&Math.abs(lon)<=180&&Math.abs(lat)<=90)coords=[lon,lat];
      }
      if(!coords)continue;
      const markerEl=document.createElement('div');
      markerEl.className='storm-marker';
      markerEl.setAttribute('role','img');
      markerEl.setAttribute('aria-label',title);
      const level=read(p,'alertlevel','alertLevel','alert');
      const country=read(p,'country','affectedcountries','affectedCountry');
      const updated=read(p,'datemodified','dateModified','todate','fromdate');
      const details=[level?'Alert: '+String(level).toUpperCase():'',country?'Area: '+country:'',updated?'Updated: '+String(updated).slice(0,16):''].filter(Boolean).join(' · ');
      const marker=new maplibregl.Marker({element:markerEl})
        .setLngLat(coords)
        .setPopup(new maplibregl.Popup({offset:12}).setText(title+(details?'\n'+details:'')))
        .addTo(state.map);
      state.stormMarkers.push(marker);count++;
    }
    setStatus('gdacs-status','API OK');
    $('map-footnote').textContent=count
      ?count+' tropical cyclone location(s) plotted from GDACS. Select a marker for event details. Official warnings should always be checked with the responsible meteorological authority.'
      :'GDACS connected, but no recent tropical cyclone locations with usable coordinates were returned.';
  }
  $('reset-view').addEventListener('click',()=>state.map?.flyTo({center:[15,12],zoom:2,duration:900}));
  $('refresh-data').addEventListener('click',()=>{if(layerInfo[state.active].type==='gibs')addGibsLayer(state.active);if(state.active==='rainfall')loadRainRadar();if(['wind','temperature','pressure'].includes(state.active))loadGridLayer(state.active);if(state.selected)loadPointData(state.selected.lat,state.selected.lon);if(state.active==='cyclones')loadCyclones();});
  $('imagery-date').max=day(1);$('imagery-date').value=state.gibsDate;
  $('imagery-date').addEventListener('change',e=>{if(e.target.value){state.gibsDate=e.target.value;if(layerInfo[state.active].type==='gibs')addGibsLayer(state.active);$('imagery-date-label').textContent='Selected date · '+state.gibsDate;}});
  $('timeline-range').addEventListener('input',e=>{const offset=7-Number(e.target.value);state.gibsDate=day(offset);$('imagery-date').value=state.gibsDate;$('imagery-date-label').textContent='Selected date · '+state.gibsDate;if(layerInfo[state.active].type==='gibs')addGibsLayer(state.active);});
  $('fullscreen').addEventListener('click',()=>{const el=document.querySelector('.map-wrap');if(!document.fullscreenElement)el.requestFullscreen?.();else document.exitFullscreen?.();});
  $('locate').addEventListener('click',()=>{if(!navigator.geolocation){$('weather-state').textContent='Location is not supported by this browser.';return;}navigator.geolocation.getCurrentPosition(p=>{const {latitude,longitude}=p.coords;state.map.flyTo({center:[longitude,latitude],zoom:6});selectPoint(latitude,longitude);},()=>{$('weather-state').textContent='Location permission was not granted. You can select a point directly on the map.';},{enableHighAccuracy:false,timeout:10000,maximumAge:300000});});
  initMap();
})();