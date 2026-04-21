// ==========================================
// TrackmyBus Route Tracking System - V4 Enterprise
// ==========================================

// --- 1. DATA GENERATION (20 SURAT ROUTES) ---
const SURAT_HUBS = ['Adajan', 'Varachha', 'Katargam', 'Udhna', 'Vesu', 'Piplod', 'Pandesara', 'Sachin', 'Bhatar', 'Majura Gate', 'Chowk Bazar', 'Rander', 'Sarthana', 'Kamrej', 'Bhestan', 'Amroli', 'Dindoli', 'Olpad', 'Palanpur Patia', 'City Light', 'Athwa Gate'];
const MOCK_ROUTES = [];
const SURAT_CENTER_LAT = 21.1702;
const SURAT_CENTER_LNG = 72.8311;

for (let i = 0; i < 20; i++) {
    const startObj = SURAT_HUBS[Math.floor(Math.random() * SURAT_HUBS.length)];
    let endObj = SURAT_HUBS[Math.floor(Math.random() * SURAT_HUBS.length)];
    while (endObj === startObj) endObj = SURAT_HUBS[Math.floor(Math.random() * SURAT_HUBS.length)];

    const stopsCount = Math.floor(Math.random() * 4) + 6; 
    const stops = [];
    
    let baseLat = SURAT_CENTER_LAT + (Math.random() * 0.1 - 0.05);
    let baseLng = SURAT_CENTER_LNG + (Math.random() * 0.1 - 0.05);
    let stepLat = (Math.random() * 0.015 - 0.0075);
    let stepLng = (Math.random() * 0.015 - 0.0075);

    for (let s = 0; s < stopsCount; s++) {
        stops.push({
            id: `R${i+1}-S${s+1}`,
            name: s === 0 ? `${startObj} Terminal` : s === stopsCount-1 ? `${endObj} Junction` : `Stop ${s} (${Math.round((baseLat + (stepLat * s))*1000)/1000})`,
            lat: baseLat + (stepLat * s),
            lng: baseLng + (stepLng * s)
        });
    }

    MOCK_ROUTES.push({
        id: `R${i+1}`,
        title: `${startObj} to ${endObj} (Route ${i+1})`,
        stops: stops
    });
}

let simulatedBackendBuses = [];
for(let i = 0; i < 20; i++) {
    const route = MOCK_ROUTES[i];
    simulatedBackendBuses.push({
        busId: `TRK-${1000 + i}`,
        routeId: route.id,
        type: 'virtual',
        active: true,
        seatCount: Math.floor(Math.random() * 40) + 10,
        lat: route.stops[0].lat,
        lng: route.stops[0].lng,
        stopIdx: Math.floor(Math.random() * 4),
        progress: Math.random() 
    });
}

const session = {
    role: null, 
    activeDriverTrip: null,
    passengerActiveBooking: null // To track live ticket mapping
};

// Maps & Markers
let driverMap, passengerMap, masterMap;
let passengerBusMarkers = {};
let masterBusMarkers = {};
let driverLocationMarker = null;

// Extracted Global Roster of Valid Drivers. System admin can "enroll" new ones.
const ValidDrivers = Array.from({length: 20}, (_, i) => `driver_${i+1}`);

// Icons (SVG Bus Shapes)
const busSvg = `<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M4 16c0 .88.39 1.67 1 2.22V20c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h8v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1.78c.61-.55 1-1.34 1-2.22V6c0-3.5-3.58-4-8-4s-8 .5-8 4v10zm3.5 1c-.83 0-1.5-.67-1.5-1.5S6.67 14 7.5 14s1.5.67 1.5 1.5S8.33 17 7.5 17zm9 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm-10-8V6h10v4H6.5z"/></svg>`;

const MasterIcon = L.divIcon({ html: `<div class="w-8 h-8 text-masterGold drop-shadow-[0_0_8px_rgba(253,224,71,0.6)]">${busSvg}</div>`, className: '', iconSize: [32, 32], iconAnchor: [16,16] });
const DriverIcon = L.divIcon({ html: `<div class="w-8 h-8 text-neonCyan drop-shadow-[0_0_8px_rgba(0,242,254,0.6)]">${busSvg}</div>`, className: '', iconSize: [32, 32], iconAnchor: [16,16] });
const PassengerBusIcon = L.divIcon({ html: `<div class="w-8 h-8 text-neonPurple drop-shadow-[0_0_8px_rgba(79,172,254,0.6)]">${busSvg}</div>`, className: '', iconSize: [32, 32], iconAnchor: [16,16] });

// --- 2. AUTHENTICATION & UI MGMT ---
let pendingRoleInit = null;

window.showAuth = function(role) {
    pendingRoleInit = role;
    document.getElementById('role-selection').classList.add('hidden');
    document.getElementById('auth-form-container').classList.remove('hidden');
    document.getElementById('auth-id').value = '';
    document.getElementById('auth-pass').value = '';
    
    if (role === 'master') {
        document.getElementById('auth-title').innerHTML = '<span class="text-masterGold">Administrator Node</span>';
        document.getElementById('auth-id').placeholder = "Master ID";
    } else {
        document.getElementById('auth-title').innerHTML = '<span class="text-neonCyan">Driver Node Login</span>';
        document.getElementById('auth-id').placeholder = "Driver ID";
    }
}

document.getElementById('auth-submit-btn').addEventListener('click', () => {
    const id = document.getElementById('auth-id').value.toLowerCase();
    const pass = document.getElementById('auth-pass').value;

    if (pendingRoleInit === 'master') {
        if (id === 'saymyname' && pass === 'WalterWhite') {
            Swal.fire({title: 'Access Granted', text: 'Welcome, Heisenberg', icon: 'success', background: '#111111', color: '#fff', confirmButtonColor: '#fde047'});
            switchView('master');
        } else {
            Swal.fire({title: 'Access Denied', text: 'Invalid Master Credentials', icon: 'error', background: '#111111', color: '#fff'});
        }
    } else if (pendingRoleInit === 'driver') {
        if (ValidDrivers.includes(id) && pass === '1234') {
            Swal.fire({title: 'Access Granted', text: `Welcome ${id.toUpperCase()}`, icon: 'success', background: '#111111', color: '#fff', confirmButtonColor: '#00f2fe'});
            switchView('driver');
        } else {
            Swal.fire({title: 'Access Denied', text: 'Invalid Driver Badge or Password.', icon: 'error', background: '#111111', color: '#fff'});
        }
    }
});

window.switchView = function(role) {
    session.role = role;
    document.getElementById('login-view').classList.add('hidden');
    document.getElementById('driver-view').classList.add('hidden');
    document.getElementById('passenger-view').classList.add('hidden');
    document.getElementById('master-view').classList.add('hidden');
    
    document.getElementById('user-profile').classList.remove('hidden');
    const badge = document.getElementById('role-badge');
    
    if (role === 'master') {
        document.getElementById('master-view').classList.remove('hidden');
        badge.innerText = 'MASTER NODE';
        badge.className = 'px-3 py-1 rounded-full text-xs font-bold bg-masterGold/20 text-masterGold border border-masterGold/50';
        setTimeout(() => initMasterMap(), 200);
    } 
    else if (role === 'driver') {
        document.getElementById('driver-view').classList.remove('hidden');
        badge.innerText = 'DRIVER NODE';
        badge.className = 'px-3 py-1 rounded-full text-xs font-bold bg-neonCyan/20 text-neonCyan border border-neonCyan/50';
        setTimeout(() => { if(driverMap) driverMap.invalidateSize(); }, 200);
    } 
    else {
        document.getElementById('passenger-view').classList.remove('hidden');
        badge.innerText = 'PASSENGER MODE';
        badge.className = 'px-3 py-1 rounded-full text-xs font-bold bg-neonPurple/20 text-neonPurple border border-neonPurple/50';
        if (!passengerMap) initLeafletMap('passenger-map', SURAT_CENTER_LAT, SURAT_CENTER_LNG, 12);
        else passengerMap.invalidateSize();
    }
}

document.getElementById('logout-btn').addEventListener('click', () => {
    if (session.role === 'driver') stopDriverTrip();
    session.role = null;
    session.passengerActiveBooking = null;
    document.getElementById('active-ticket-overlay').classList.add('translate-y-full');
    document.getElementById('user-profile').classList.add('hidden');
    document.getElementById('master-view').classList.add('hidden');
    document.getElementById('driver-view').classList.add('hidden');
    document.getElementById('passenger-view').classList.add('hidden');
    document.getElementById('login-view').classList.remove('hidden');
    document.getElementById('role-selection').classList.remove('hidden');
    document.getElementById('auth-form-container').classList.add('hidden');
});

// --- 3. INIT & CORE UTILS ---
document.addEventListener('DOMContentLoaded', () => {
    const pSelect = document.getElementById('passenger-route-select');
    const dSelect = document.getElementById('driver-route-select');
    
    MOCK_ROUTES.forEach(r => {
        pSelect.innerHTML += `<option value="${r.id}">${r.title}</option>`;
        dSelect.innerHTML += `<option value="${r.id}">${r.title}</option>`;
    });

    document.getElementById('seat-minus').addEventListener('click', () => updateSeatCount(-1));
    document.getElementById('seat-plus').addEventListener('click', () => updateSeatCount(1));
    document.getElementById('start-trip-btn').addEventListener('click', startDriverTrip);
    document.getElementById('stop-trip-btn').addEventListener('click', stopDriverTrip);
    document.getElementById('driver-route-select').addEventListener('change', initDriverRouteMap);
    document.getElementById('passenger-route-select').addEventListener('change', initPassengerRoute);

    setInterval(physicsTick, 1500); 
    setInterval(uiPollingLoop, 2000); 
});

function initLeafletMap(containerId, lat, lng, zoom=13) {
    const map = L.map(containerId).setView([lat, lng], zoom);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        attribution: 'OSM', subdomains: 'abcd', maxZoom: 19
    }).addTo(map);
    return map;
}

function drawRoutePolyline(map, route, color='#00f2fe') {
    const latlngs = route.stops.map(s => [s.lat, s.lng]);
    const pl = L.polyline(latlngs, { color: color, weight: 3, opacity: 0.6, dashArray: '5, 5' }).addTo(map);
    map.fitBounds(pl.getBounds(), { padding: [30, 30] });

    route.stops.forEach((s, idx) => {
        L.circleMarker([s.lat, s.lng], { radius: 5, fillColor: '#0f172a', color: color, weight: 2, fillOpacity: 1 }).addTo(map)
         .bindPopup(`<b>${s.name}</b>`);
    });
}

// --- 4. MASTER DASHBOARD BUSINESS MODALS ---
window.openAddDriverPortal = function() {
    Swal.fire({
        title: 'Enroll Corporate Driver',
        html: `
            <div class="flex flex-col space-y-4">
                <input type="text" id="new-driver-id" class="swal2-input bg-[#050505] text-white border-gray-700 !mt-0 !w-auto mx-4" placeholder="Driver ID (e.g. driver_21)">
                <input type="text" id="new-driver-name" class="swal2-input bg-[#050505] text-white border-gray-800 !mt-0 !w-auto mx-4" placeholder="Full Legal Name">
                <input type="number" id="new-driver-exp" class="swal2-input bg-[#050505] text-white border-gray-800 !mt-0 !w-auto mx-4" placeholder="Experience (Years)">
                <input type="tel" id="new-driver-phone" class="swal2-input bg-[#050505] text-white border-gray-800 !mt-0 !w-auto mx-4" placeholder="Mobile Number (+91)">
            </div>
        `,
        confirmButtonText: 'Authorize Credentials',
        showCancelButton: true,
        background: '#111111', color: '#fff', confirmButtonColor: '#fde047',
        preConfirm: () => {
            const id = document.getElementById('new-driver-id').value;
            const name = document.getElementById('new-driver-name').value;
            const exp = document.getElementById('new-driver-exp').value;
            const phone = document.getElementById('new-driver-phone').value;
            if(!id || !name || !exp || !phone) Swal.showValidationMessage('All fields are required.');
            return { id, name, exp, phone };
        }
    }).then((result) => {
        if(result.isConfirmed) {
            ValidDrivers.push(result.value.id.toLowerCase());
            // Optionally, add them to the global driverNames simulation if wanted
            driverNames.push(result.value.name);
            Swal.fire({
                title: 'Enrolled Successfully', 
                html: `Driver <b>${result.value.id.toUpperCase()}</b> (${result.value.name})<br>can now authenticate with passcode <b>1234</b>.`, 
                icon: 'success', background: '#111111', color: '#fff', confirmButtonColor: '#4facfe'
            });
        }
    });
};

window.openFinancePortal = function() {
    Swal.fire({
        title: 'Fleet Financials & Insurance',
        html: `
            <div class="text-left space-y-4 mt-6 text-sm bg-[#050505] p-5 rounded-2xl border border-gray-800">
                <div class="flex flex-col border-b border-gray-800 pb-4">
                    <div class="flex justify-between items-center mb-1">
                        <span class="text-gray-400 uppercase tracking-widest text-xs font-bold">Vehicle TRK-1004 Insurance (Q3)</span> 
                        <span class="text-masterRed font-bold bg-masterRed/10 px-2 py-1 rounded text-[10px] uppercase">Pending (₹32,500)</span>
                    </div>
                    <span class="text-[11px] text-gray-500">Policy #ICICI-LB-883921 • Due: 28th April</span>
                </div>
                <div class="flex flex-col border-b border-gray-800 pb-4">
                    <div class="flex justify-between items-center mb-1">
                        <span class="text-gray-400 uppercase tracking-widest text-xs font-bold">Monthly Tolls Aggregated</span> 
                        <span class="text-green-400 font-bold bg-green-500/10 px-2 py-1 rounded text-[10px] uppercase">Processed (₹12,400)</span>
                    </div>
                    <span class="text-[11px] text-gray-500">NHAI FASTag Auto-Debit via HDFC Bank</span>
                </div>
                <div class="flex flex-col border-b border-gray-800 pb-4">
                    <div class="flex justify-between items-center mb-1">
                        <span class="text-gray-400 uppercase tracking-widest text-xs font-bold">Maintenance Parts & Tools</span> 
                        <span class="text-masterGold font-bold bg-masterGold/10 px-2 py-1 rounded text-[10px] uppercase">Processing (₹45,200)</span>
                    </div>
                    <span class="text-[11px] text-gray-500">Surat Industrial Hardware • Invoice Ref: SRT-1192</span>
                </div>
                <div class="flex flex-col border-b border-gray-800 pb-4">
                    <div class="flex justify-between items-center mb-1">
                        <span class="text-gray-400 uppercase tracking-widest text-xs font-bold">Diesel Central Hub (Weekly)</span> 
                        <span class="text-masterRed font-bold bg-masterRed/10 px-2 py-1 rounded text-[10px] uppercase">Pending (₹1,24,500)</span>
                    </div>
                    <span class="text-[11px] text-gray-500">Bharat Petroleum Corp Ltd.</span>
                </div>
                <div class="flex flex-col pt-1">
                    <div class="flex justify-between items-center mb-1">
                        <span class="text-gray-400 uppercase tracking-widest text-xs font-bold">Driver Payroll Disbursement</span> 
                        <span class="text-green-400 font-bold bg-green-500/10 px-2 py-1 rounded text-[10px] uppercase">Cleared (₹3,05,000)</span>
                    </div>
                    <span class="text-[11px] text-gray-500">${ValidDrivers.length} Active Profiles • Cycle: Next 1st May</span>
                </div>
            </div>
        `,
        width: 700,
        background: '#111111', color: '#fff', confirmButtonColor: '#fde047'
    });
};

window.openMaintenancePortal = function() {
    Swal.fire({
        title: 'Active Maintenance Logs',
        html: `
            <div class="text-left space-y-4 mt-6 text-sm bg-[#050505] p-5 rounded-2xl border border-gray-800">
                <div class="flex justify-between items-center p-3 bg-gray-800/80 rounded-xl border-l-4 border-masterRed shadow-lg">
                    <div class="flex flex-col"><span class="font-bold text-white tracking-widest text-lg">TRK-1011</span><span class="text-[11px] text-gray-400 uppercase tracking-widest">Odometer: 142,500 km</span></div>
                    <div class="text-right flex flex-col"><span class="text-masterRed font-bold text-xs uppercase">Awaiting Tire Rotation</span><span class="text-gray-500 text-[10px]">Cost Est: ₹8,000</span></div>
                </div>
                <div class="flex justify-between items-center p-3 bg-gray-800/80 rounded-xl border-l-4 border-masterRed shadow-lg">
                    <div class="flex flex-col"><span class="font-bold text-white tracking-widest text-lg">TRK-1002</span><span class="text-[11px] text-gray-400 uppercase tracking-widest">Odometer: 98,200 km</span></div>
                    <div class="text-right flex flex-col"><span class="text-masterRed font-bold text-xs uppercase">Engine Oil Overdue</span><span class="text-gray-500 text-[10px]">Cost Est: ₹4,500</span></div>
                </div>
                <div class="flex justify-between items-center p-3 bg-gray-800/80 rounded-xl border-l-4 border-masterGold shadow-lg">
                    <div class="flex flex-col"><span class="font-bold text-white tracking-widest text-lg">TRK-1015</span><span class="text-[11px] text-gray-400 uppercase tracking-widest">Odometer: 61,000 km</span></div>
                    <div class="text-right flex flex-col"><span class="text-masterGold font-bold text-xs uppercase">In Shop - HVAC Fix</span><span class="text-gray-500 text-[10px]">Cost Est: ₹12,000</span></div>
                </div>
                <div class="flex justify-between items-center p-3 bg-gray-800/80 rounded-xl border-l-4 border-green-500 shadow-lg mt-6">
                    <div class="flex flex-col"><span class="font-bold text-white tracking-widest text-lg">All Other 17 Nodes</span><span class="text-[11px] text-gray-400 uppercase tracking-widest">Routine Inspections Clear</span></div>
                    <div class="text-right flex flex-col"><span class="text-green-400 font-bold text-xs uppercase">Integrity 100%</span><span class="text-gray-500 text-[10px]">No Actions Needed</span></div>
                </div>
            </div>
        `,
        width: 700,
        background: '#111111', color: '#fff', confirmButtonColor: '#fde047'
    });
};

function initMasterMap() {
    if (!masterMap) {
        masterMap = initLeafletMap('master-map', SURAT_CENTER_LAT, SURAT_CENTER_LNG, 12);
        MOCK_ROUTES.forEach(route => {
            const latlngs = route.stops.map(s => [s.lat, s.lng]);
            L.polyline(latlngs, { color: '#334155', weight: 1, opacity: 0.3 }).addTo(masterMap);
        });
    }
    masterMap.invalidateSize();
    pollMasterView();
}

const driverNames = ["Ramesh Bhai", "Suresh Patel", "Prakash Desai", "Sanjay Shah", "Hitesh Mehta", "Vijay Solanki", "Mahesh Parmar"];
const trafficSigns = ["Running Smoothly", "Heavy Traffic Ahead", "Clear Roads", "Moderate Congestion", "Arriving Early"];

window.showDriverDetails = function(busId) {
    const dName = driverNames[Math.floor(Math.random() * driverNames.length)];
    const dPhone = "+91 " + Math.floor(Math.random() * 9000000000 + 1000000000);
    const dExp = Math.floor(Math.random() * 15) + 3;
    const dSign = trafficSigns[Math.floor(Math.random() * trafficSigns.length)];
    
    Swal.fire({
        title: `Bus ${busId} Logistics`,
        html: `
            <div class="text-left space-y-3 mt-4">
                <p class="text-gray-400">Driver Operator: <br><strong class="text-white text-lg">${dName}</strong></p>
                <p class="text-gray-400">Communication Link: <br><strong class="text-neonCyan">${dPhone}</strong></p>
                <p class="text-gray-400">Veteran Experience: <br><strong class="text-white">${dExp} Years</strong></p>
                <div class="mt-4 p-3 bg-gray-800 rounded border border-gray-700">
                    <p class="text-xs text-masterGold uppercase tracking-widest mb-1">Route Status Beacon</p>
                    <p class="text-white font-bold">${dSign}</p>
                </div>
            </div>
        `,
        icon: 'info',
        background: '#111111', color: '#fff', confirmButtonColor: '#fde047', confirmButtonText: 'Acknowledge'
    });
}

function pollMasterView() {
    if(!masterMap) return;
    document.getElementById('master-stat-buses').innerText = simulatedBackendBuses.length;
    document.getElementById('master-stat-drivers').innerText = simulatedBackendBuses.length; 
    let totalPassengers = simulatedBackendBuses.reduce((a, b) => a + b.seatCount, 0); // Correct logic for passenger counts based on active seats
    document.getElementById('master-stat-passengers').innerText = totalPassengers > 0 ? totalPassengers : 450;

    let feedHtml = '';
    const currentBusIds = new Set(simulatedBackendBuses.map(b => b.busId));
    Object.keys(masterBusMarkers).forEach(busId => {
        if (!currentBusIds.has(busId)) { masterMap.removeLayer(masterBusMarkers[busId]); delete masterBusMarkers[busId]; }
    });

    simulatedBackendBuses.forEach(bus => {
        feedHtml += `
            <div onclick="showDriverDetails('${bus.busId}')" class="bg-cardBg p-3 rounded-lg border border-gray-700 hover:border-masterGold transition-colors cursor-pointer hover:bg-gray-800">
                <div class="flex justify-between items-center mb-1">
                    <span class="text-sm font-bold text-white">${bus.busId}</span>
                    <span class="text-xs text-gray-400">${MOCK_ROUTES.find(r=>r.id===bus.routeId)?.title.split(' ')[0]} bound</span>
                </div>
                <div class="text-[11px] text-gray-500 flex justify-between">
                    <span>${bus.seatCount} onboard crowd</span>
                    <span class="text-neonCyan">Active</span>
                </div>
            </div>
        `;
        if(!masterBusMarkers[bus.busId]) {
            masterBusMarkers[bus.busId] = L.marker([bus.lat, bus.lng], { icon: MasterIcon }).addTo(masterMap);
        } else {
            masterBusMarkers[bus.busId].setLatLng([bus.lat, bus.lng]);
        }
        masterBusMarkers[bus.busId].bindTooltip(`<b>${bus.busId}</b><br>${bus.seatCount} onboard`, {direction: 'top'});
    });
    document.getElementById('master-feed').innerHTML = feedHtml;
}

// --- 5. DRIVER DASHBOARD LOGIC ---
function initDriverRouteMap() {
    const routeId = document.getElementById('driver-route-select').value;
    const route = MOCK_ROUTES.find(r => r.id === routeId);
    if (!route || !driverMap) {
        if(document.getElementById('driver-map').childNodes.length === 0) {
           driverMap = initLeafletMap('driver-map', route?.stops[0].lat || SURAT_CENTER_LAT, route?.stops[0].lng || SURAT_CENTER_LNG, 14);
        }
        if(!route) return;
    }
    
    if (driverMap) driverMap.eachLayer(layer => { if(layer instanceof L.Polyline || layer instanceof L.CircleMarker) layer.remove(); });
    drawRoutePolyline(driverMap, route, '#00f2fe');
    if (driverLocationMarker) { driverLocationMarker.remove(); driverLocationMarker = null; }
}

function startDriverTrip() {
    const rId = document.getElementById('driver-route-select').value;
    if(!rId || !driverMap) { Swal.fire({title: 'Error', text: 'Select an assigned route first!', icon: 'warning', background: '#111111', color: '#fff'}); return; }
    
    document.getElementById('start-trip-btn').classList.add('hidden');
    document.getElementById('stop-trip-btn').classList.remove('hidden');
    document.getElementById('driver-route-select').disabled = true;
    
    const route = MOCK_ROUTES.find(r => r.id === rId);
    let currentSeats = parseInt(document.getElementById('seat-count').innerText) || 40;

    session.activeDriverTrip = {
        busId: 'DRV-YOU', routeId: rId, active: true, type: 'driver',
        seatCount: currentSeats, stopIdx: 0, progress: 0, lat: route.stops[0].lat, lng: route.stops[0].lng
    };

    simulatedBackendBuses.push(session.activeDriverTrip);
    driverLocationMarker = L.marker([session.activeDriverTrip.lat, session.activeDriverTrip.lng], {icon: DriverIcon}).addTo(driverMap)
                           .bindPopup("<b>Broadcasting GPS</b>").openPopup();
}

function stopDriverTrip() {
    document.getElementById('stop-trip-btn').classList.add('hidden');
    document.getElementById('start-trip-btn').classList.remove('hidden');
    document.getElementById('driver-route-select').disabled = false;
    simulatedBackendBuses = simulatedBackendBuses.filter(b => b.busId !== 'DRV-YOU');
    session.activeDriverTrip = null;
    if (driverLocationMarker) { driverMap.removeLayer(driverLocationMarker); driverLocationMarker = null; }
}

function updateSeatCount(delta) {
    const countEl = document.getElementById('seat-count');
    let c = parseInt(countEl.innerText) + delta;
    if(c < 0) c = 0; if(c > 60) c = 60;
    countEl.innerText = c;
    if (session.activeDriverTrip) {
        const bus = simulatedBackendBuses.find(b => b.busId === 'DRV-YOU');
        if (bus) bus.seatCount = c;
    }
}

// --- 6. PASSENGER BOOKING & MAP LOGIC ---
let activePassengerRouteDesc = '';

window.openBookingPortal = function() {
    const activeRouteId = document.getElementById('passenger-route-select').value;
    if(!activeRouteId) { Swal.fire({title: 'Notice', text: 'Select a Route first from the Naviagtor.', icon: 'info', background: '#111111', color: '#fff'}); return; }
    const route = MOCK_ROUTES.find(r => r.id === activeRouteId);
    document.getElementById('booking-route-field').value = route.title;
    activePassengerRouteDesc = route.title;
    document.getElementById('booking-modal').classList.remove('hidden');
}

window.closeBookingPortal = function() {
    document.getElementById('booking-modal').classList.add('hidden');
}

window.processPayment = function() {
    const activeRouteId = document.getElementById('passenger-route-select').value;
    Swal.fire({
        title: 'Verifying Transaction...', allowOutsideClick: false, didOpen: () => { Swal.showLoading() }, background: '#111111', color: '#fff'
    });
    
    setTimeout(() => {
        closeBookingPortal();
        Swal.fire({
            title: 'Ticket Confirmed!', html: `You have successfully booked a seat on <br><b class="text-neonPurple">${activePassengerRouteDesc}</b>`,
            icon: 'success', background: '#111111', color: '#fff', confirmButtonColor: '#4facfe'
        });
        
        // Setup Active Live Tracking Feed
        const liveBusesOnRoute = simulatedBackendBuses.filter(b => b.routeId === activeRouteId);
        if(liveBusesOnRoute.length > 0) {
            // Pick a random live bus on this route to track for the ticket
            const assignedBus = liveBusesOnRoute[Math.floor(Math.random() * liveBusesOnRoute.length)];
            session.passengerActiveBooking = { routeId: activeRouteId, busId: assignedBus.busId };
            
            document.getElementById('active-ticket-overlay').classList.remove('translate-y-full');
            pollPassengerView(); // Force update
        }

    }, 1500);
}

function initPassengerRoute() {
    const routeId = document.getElementById('passenger-route-select').value;
    const route = MOCK_ROUTES.find(r => r.id === routeId);
    if (!route) return;

    document.getElementById('empty-route-state').classList.add('hidden');
    document.getElementById('route-info-panel').classList.remove('hidden');
    document.getElementById('active-ticket-overlay').classList.add('translate-y-full');
    session.passengerActiveBooking = null; // Clear previous tracking

    const tlContainer = document.getElementById('stops-timeline');
    tlContainer.innerHTML = '';
    route.stops.forEach((s) => {
        tlContainer.innerHTML += `
            <div class="relative pl-6 pb-6 cursor-pointer hover:bg-gray-800/50 rounded-r-lg transition-colors group" onclick="passengerMap.setView([${s.lat}, ${s.lng}], 16)">
                <div class="timeline-dot group-hover:scale-125 transition-transform"></div>
                <div class="text-white text-sm font-semibold">${s.name}</div>
            </div>
        `;
    });

    if (!passengerMap) passengerMap = initLeafletMap('passenger-map', route.stops[0].lat, route.stops[0].lng, 13);
    
    passengerMap.eachLayer(layer => {
        if (layer instanceof L.Marker || layer instanceof L.Polyline || layer instanceof L.CircleMarker) passengerMap.removeLayer(layer);
    });
    passengerBusMarkers = {};

    drawRoutePolyline(passengerMap, route, '#4facfe');
    pollPassengerView(); 
}

// --- 7. PHYSICS SIMULATOR & UI POLLING ---
function physicsTick() {
    simulatedBackendBuses.forEach(bus => {
        const route = MOCK_ROUTES.find(r => r.id === bus.routeId);
        if (!route) return;

        if (bus.stopIdx < route.stops.length - 1) {
            bus.progress += 0.08; 
            if (bus.progress >= 1.0) { bus.stopIdx++; bus.progress = 0; }
            if (bus.stopIdx < route.stops.length - 1) {
                const s1 = route.stops[bus.stopIdx];
                const s2 = route.stops[bus.stopIdx + 1];
                bus.lat = s1.lat + (s2.lat - s1.lat) * bus.progress;
                bus.lng = s1.lng + (s2.lng - s1.lng) * bus.progress;
            } else {
                if (bus.type === 'virtual') { bus.stopIdx = 0; bus.progress = 0; }
            }
        }

        if (bus.type === 'virtual' && Math.random() > 0.8) {
            bus.seatCount += Math.floor(Math.random() * 7) - 3; 
            if (bus.seatCount < 0) bus.seatCount = 0; if (bus.seatCount > 60) bus.seatCount = 60;
        }

        if (session.role === 'driver' && bus.busId === 'DRV-YOU' && driverLocationMarker) {
            driverLocationMarker.setLatLng([bus.lat, bus.lng]);
            driverMap.setView([bus.lat, bus.lng], driverMap.getZoom(), {animate: true});
        }
    });
}

function uiPollingLoop() {
    if (session.role === 'passenger') pollPassengerView();
    if (session.role === 'master') pollMasterView();
}

function pollPassengerView() {
    const activeRouteId = document.getElementById('passenger-route-select').value;
    if(!activeRouteId || !passengerMap) return;

    const liveBuses = simulatedBackendBuses.filter(b => b.routeId === activeRouteId);
    document.getElementById('pass-live-bus-count').innerText = liveBuses.length;
    
    if(liveBuses.length > 0) {
        let avg = liveBuses.reduce((acc, b) => acc + b.seatCount, 0) / liveBuses.length;
        document.getElementById('pass-live-seats').innerText = Math.round(avg);
    } else { document.getElementById('pass-live-seats').innerText = '--'; }

    const currentBusIds = new Set(liveBuses.map(b => b.busId));
    Object.keys(passengerBusMarkers).forEach(busId => {
        if (!currentBusIds.has(busId)) { passengerMap.removeLayer(passengerBusMarkers[busId]); delete passengerBusMarkers[busId]; }
    });

    liveBuses.forEach(bus => {
        let etaNum = (bus.stopIdx < MOCK_ROUTES.find(r=>r.id===activeRouteId).stops.length - 1) ? Math.floor((1 - bus.progress)*5)+2 : 0;
        let eta = etaNum > 0 ? etaNum + 'm' : 'Arriving';
        
        if(!passengerBusMarkers[bus.busId]) {
            passengerBusMarkers[bus.busId] = L.marker([bus.lat, bus.lng], { icon: PassengerBusIcon }).addTo(passengerMap);
        } else {
            passengerBusMarkers[bus.busId].setLatLng([bus.lat, bus.lng]);
        }
        passengerBusMarkers[bus.busId].bindPopup(`
            <div class="text-center pb-1">
                <b class="text-neonPurple">${bus.busId}</b>
                <div class="flex justify-between text-xs mt-2 border-t border-gray-700 pt-2 w-32">
                    <span class="text-gray-400">Crowd: <b class="text-white">${bus.seatCount}/60</b></span>
                    <span class="text-gray-400">ETA: <b class="text-neonCyan">${eta}</b></span>
                </div>
            </div>
        `);
        
        // Update Live Ticket Overlay if active
        if(session.passengerActiveBooking && session.passengerActiveBooking.busId === bus.busId) {
            document.getElementById('ticket-bus-id').innerText = bus.busId;
            document.getElementById('ticket-route-name').innerText = MOCK_ROUTES.find(r=>r.id===activeRouteId).title;
            document.getElementById('ticket-crowd').innerText = bus.seatCount;
            document.getElementById('ticket-eta').innerText = eta;
        }
    });
}
