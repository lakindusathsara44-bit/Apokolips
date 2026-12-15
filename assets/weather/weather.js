(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const day = (offset=1) => { const d=new Date(); d.setUTCDate(d.getUTCDate()-offset); return d.toISOString().slice(0,10); };
  const state = { map:null, active:'visible', marker:null, stormMarkers:[], selected:null, lastWeather:null, gibsDate:day(1) };
  const layerInfo = {
    visible:{label:'SATELLITE VISIBLE',type:'gibs',id:'MODIS_Terra_CorrectedReflectance_TrueColor',format:'jpg',title:'NASA MODIS true colour'},
    infrared:{label:'INFRARED',type:'gibs',id:'MODIS_Terra_Brightness_Temp_Band31_Day',format:'png',title:'MODIS thermal brightness temperature'},
    'water-vapor':{label:'WATER VAPOR',type:'gibs',id:'MODIS_Terra_Water_Vapor_5km_Day',format:'png',title:'MODIS water vapour (day)'},
    rainfall:{label:'RAINFALL',type:'point',title:'Precipitation at selected coordinates'},
    wind:{label:'WIND',type:'point',title:'Wind at selected coordinates'},
    temperature:{label:'TEMPERATURE',type:'point',title:'2 m air temperature at selected coordinates'},
    pressure:{label:'PRESSURE',type:'point',title:'Mean sea-level pressure at selected coordinates'},
    cyclones:{label:'CYCLONES',type:'feed',title:'GDACS tropical cyclone events'},
    'cloud-motion':{label:'CLOUD MOTION',type:'info',title:'Derived satellite motion vectors'},
    lightning:{label:'LIGHTNING',type:'info',title:'Regional lightning satellite observations'},
    alerts:{label:'WEATHER ALERTS',type:'info',title:'Official national alert feeds'},
    ocean:{label:'OCEAN',type:'marine',title:'Ocean model sample at selected coordinates'}
  };
  function setStatus(id,text){const el=$(id);if(el)el.textContent=text;}
  function clock(){const d=new Date();$('utc-clock').textContent=d.toISOString().slice(11,19);$('utc-date').textContent=d.toISOString().slice(0,10)+' UTC';}
  clock();setInterval(clock,1000);
  function initMap(){
    if(!window.maplibregl){$('map-loading').innerHTML='<b>Map library could not load</b><small>Check your connection and reload this page.</small>';return;}
    const style={version:8,sources:{osm:{type:'raster',tiles:['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],tileSize:256,attribution:'© OpenStreetMap contributors'}},layers:[{id:'osm-base',type:'raster',source:'osm',minzoom:0,maxzoom:19}]};
    state.map=new maplibregl.Map({container:'weather-map',style,center:[15,12],zoom:2,minZoom:1,maxZoom:9,renderWorldCopies:true,attributionControl:false});
    state.map.addControl(new maplibregl.NavigationControl({showCompass:true}), 'top-right');
    state.map.addControl(new maplibregl.AttributionControl({compact:true}),'bottom-right');
    state.map.on('load',()=>{ $('map-loading').classList.add('hidden'); addGibsLayer('visible'); setStatus('gibs-status','READY'); updateZoom(); });
    state.map.on('zoom',updateZoom);
    state.map.on('click',e=>selectPoint(e.lngLat.lat,e.lngLat.lng));
    state.map.on('error',e=>{if(e?.sourceId==='gibs-overlay')setStatus('gibs-status','CHECK FEED');});
  }
  function updateZoom(){if(state.map)$('zoom-readout').textContent='ZOOM '+state.map.getZoom().toFixed(1);}
  function addGibsLayer(key){
    const info=layerInfo[key], map=state.map;if(!map||!info?.id)return;
    if(map.getLayer('gibs-overlay'))map.removeLayer('gibs-overlay');
    if(map.getSource('gibs-overlay'))map.removeSource('gibs-overlay');
    const url='https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/'+info.id+'/default/'+state.gibsDate+'/GoogleMapsCompatible_Level9/{z}/{y}/{x}.'+info.format;
    map.addSource('gibs-overlay',{type:'raster',tiles:[url],tileSize:256, minzoom:0,maxzoom:9});
    map.addLayer({id:'gibs-overlay',type:'raster',source:'gibs-overlay',paint:{'raster-opacity':0.78,'raster-fade-duration':200}});
    setStatus('gibs-status','REQUESTED');
    $('map-footnote').textContent=info.title+' · Observation date '+state.gibsDate+' · NASA GIBS. Actual acquisition and publication time may differ.';
  }
  function setActive(key){
    state.active=key;const info=layerInfo[key];$('active-layer-label').textContent=info.label;
    document.querySelectorAll('.layer').forEach(b=>{const active=b.dataset.layer===key;b.classList.toggle('active',active);const s=b.querySelector('.layer-state');if(s)s.textContent=active?(info.type==='info'?'INFO':'ON'):'OFF';});
    if(info.type==='gibs'){addGibsLayer(key);return;}
    if(state.map?.getLayer('gibs-overlay'))state.map.setLayoutProperty('gibs-overlay','visibility','none');
    if(info.type==='feed'){loadCyclones();$('map-footnote').textContent='GDACS event feed. Event availability and update intervals are controlled by the source.';return;}
    if(info.type==='point'||info.type==='marine'){if(state.selected)loadPointData(state.selected.lat,state.selected.lon);else $('map-footnote').textContent='Select a point on the map to sample '+info.title.toLowerCase()+'.';return;}
    if(key==='alerts'){$('map-footnote').textContent='Global disaster information is available from GDACS; national warning coverage differs by country. Open official warning sources in the information cards below.';return;}
    if(key==='lightning'){$('map-footnote').textContent='Lightning observations are regional: GOES GLM covers the Americas and MTG LI covers Europe/Africa. No single free feed provides uniform real-time global coverage.';return;}
    if(key==='cloud-motion'){$('map-footnote').textContent='Cloud-motion vectors require sequential satellite images and optical-flow processing. This layer is identified but not presented as live until that processing service is deployed.';}
  }
  document.querySelectorAll('.layer').forEach(b=>b.addEventListener('click',()=>setActive(b.dataset.layer)));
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
    const urls=['https://www.gdacs.org/xml/rss.xml','https://www.gdacs.org/xml/rss_7days.xml'];
    let xml=null;
    for(const url of urls){try{const r=await fetch(url,{cache:'no-store'});if(r.ok){xml=await r.text();break;}}catch(e){}}
    if(!xml){setStatus('gdacs-status','UNAVAILABLE');$('map-footnote').textContent='GDACS feed could not be reached from this browser. Open gdacs.org to verify active events.';return;}
    try{
      const doc=new DOMParser().parseFromString(xml,'text/xml');const items=[...doc.querySelectorAll('item')];let count=0;
      state.stormMarkers.forEach(m=>m.remove());state.stormMarkers=[];
      for(const item of items){
        const title=item.querySelector('title')?.textContent||'GDACS event';
        const desc=item.querySelector('description')?.textContent||'';
        const category=(title+' '+desc).toLowerCase();
        if(!/(tropical cyclone|hurricane|typhoon|cyclone)/.test(category))continue;
        const point=item.getElementsByTagNameNS('*','point')[0]?.textContent||item.querySelector('point')?.textContent||'';
        const coords=point.trim().split(/[ ,]+/).map(Number);
        if(coords.length>=2&&coords.every(Number.isFinite)){
          const markerEl=document.createElement('div');markerEl.className='storm-marker';
          const marker=new maplibregl.Marker({element:markerEl}).setLngLat([coords[1],coords[0]]).setPopup(new maplibregl.Popup({offset:12}).setText(title)).addTo(state.map);state.stormMarkers.push(marker);count++;
        }
      }
      setStatus('gdacs-status','OK');$('map-footnote').textContent=count+' cyclone marker(s) plotted from GDACS RSS where geographic coordinates were supplied. Verify warnings with the official agency.';
      if(!count)$('map-footnote').textContent='GDACS feed loaded; no cyclone RSS entries with mappable coordinates were found at this time.';
    }catch(e){setStatus('gdacs-status','ERROR');}
  }
  $('reset-view').addEventListener('click',()=>state.map?.flyTo({center:[15,12],zoom:2,duration:900}));
  $('refresh-data').addEventListener('click',()=>{if(layerInfo[state.active].type==='gibs')addGibsLayer(state.active);if(state.selected)loadPointData(state.selected.lat,state.selected.lon);if(state.active==='cyclones')loadCyclones();});
  $('imagery-date').max=day(1);$('imagery-date').value=state.gibsDate;
  $('imagery-date').addEventListener('change',e=>{if(e.target.value){state.gibsDate=e.target.value;if(layerInfo[state.active].type==='gibs')addGibsLayer(state.active);$('imagery-date-label').textContent='Selected date · '+state.gibsDate;}});
  $('timeline-range').addEventListener('input',e=>{const offset=6-Number(e.target.value);state.gibsDate=day(offset);$('imagery-date').value=state.gibsDate;$('imagery-date-label').textContent='Selected date · '+state.gibsDate;if(layerInfo[state.active].type==='gibs')addGibsLayer(state.active);});
  $('fullscreen').addEventListener('click',()=>{const el=$('.map-wrap');if(!document.fullscreenElement)el.requestFullscreen?.();else document.exitFullscreen?.();});
  $('locate').addEventListener('click',()=>{if(!navigator.geolocation){$('weather-state').textContent='Location is not supported by this browser.';return;}navigator.geolocation.getCurrentPosition(p=>{const {latitude,longitude}=p.coords;state.map.flyTo({center:[longitude,latitude],zoom:6});selectPoint(latitude,longitude);},()=>{$('weather-state').textContent='Location permission was not granted. You can select a point directly on the map.';},{enableHighAccuracy:false,timeout:10000,maximumAge:300000});});
  initMap();
})();