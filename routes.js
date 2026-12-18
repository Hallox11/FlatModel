'use strict';

const express        = require('express');
const router         = express.Router();
const axios          = require('axios');
const crypto         = require('crypto');
const fs             = require('fs');
const path           = require('path');

const slScraper      = require('./slScraper');
const xvideosScraper = require('./Xvideosscraper');
const eroticScraper  = require('./eroticScraper');
const youtubeScraper = require('./youtubeScraper');
const ytMusicScraper = require('./ytMusicScraper');
const flickrController = require('./flickrController');
const freebiesScraper = require('./freebiesScraper');


const { createTvState, powerFromEvent } = require('./tvState');
const MY_SECRET = process.env.MY_SECRET || "MyUltraSecret123"; // ⚠️ move to .env

const radioFavPath = path.join(__dirname, 'config', 'favorites-radios.json');
// Ensure the config folder and file exist
if (!fs.existsSync(path.join(__dirname, 'config'))) fs.mkdirSync(path.join(__dirname, 'config'));
if (!fs.existsSync(radioFavPath)) fs.writeFileSync(radioFavPath, JSON.stringify([]));

const flickrFav   = path.join(__dirname, 'config','flickr','flickr-fav.json');
if (!fs.existsSync(flickrFav)) fs.writeFileSync(flickrFav, JSON.stringify([]));
const flickrArt   = path.join(__dirname, 'config','flickr','flickr-art.json');
if (!fs.existsSync(flickrArt)) fs.writeFileSync(flickrArt, JSON.stringify([]));
const flickrErotic   = path.join(__dirname, 'config','flickr','flickr-erotic.json');
if (!fs.existsSync(flickrErotic)) fs.writeFileSync(flickrErotic, JSON.stringify([]));


//////////////////////////////////
// Middleware to strictly enforce Second Life In-World Viewer connections
function enforceInWorldBrowser(req, res, next) {
    const userAgent = req.headers['user-agent'] || '';

    // Check if the connection comes from the Second Life internal viewer
    const isSLBrowser = userAgent.includes('SecondLife') || userAgent.includes('Dullard');

    if (isSLBrowser) {
        // Safe! It is an in-world browser. Allow the request to proceed.
        return next();
    }

    // It is an unauthorized external browser (Chrome, Firefox, Safari, etc.) -> BLOCK IT!
    console.warn(`[Security Alert] Blocked non-SL browser access attempt. User-Agent: ${userAgent}`);
    
    return res.status(403).send(`
        <div style="font-family: Arial, sans-serif; text-align: center; margin-top: 100px; color: #333;">
            <h1 style="color: #d32f2f;">Access Denied</h1>
            <p style="font-size: 1.2rem;">This application can only be loaded and viewed using a Second Life TV screen panel in-world.</p>
        </div>
    `);
}
/////////////////////////////////////

// ── [DASHBOARD] HTTP Basic auth for the admin dashboard and its APIs ──
// Set DASHBOARD_USER (optional, default "admin") and DASHBOARD_PASS in .env.
// If DASHBOARD_PASS is missing the dashboard stays disabled (fail closed).
const DASH_USER = process.env.DASHBOARD_USER || 'admin';
const DASH_PASS = process.env.DASHBOARD_PASS || '';
const _sha = s => crypto.createHash('sha256').update(String(s)).digest();

function requireDashboardAuth(req, res, next) {
    if (!DASH_PASS) {
        console.error('[Dashboard] DASHBOARD_PASS is not set - dashboard disabled.');
        return res.status(503).send('Dashboard disabled: set DASHBOARD_PASS in the environment.');
    }
    const header = req.headers.authorization || '';
    if (header.startsWith('Basic ')) {
        const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
        const i       = decoded.indexOf(':');
        const user    = i === -1 ? decoded : decoded.slice(0, i);
        const pass    = i === -1 ? ''      : decoded.slice(i + 1);
        const okUser  = crypto.timingSafeEqual(_sha(user), _sha(DASH_USER));
        const okPass  = crypto.timingSafeEqual(_sha(pass), _sha(DASH_PASS));
        if (okUser && okPass) return next();
    }
    res.set('WWW-Authenticate', 'Basic realm="Analisa TV Dashboard", charset="UTF-8"');
    return res.status(401).send('Authentication required');
}

// Factory — receives shared state from sltv.js
module.exports = function createRouter({ io, db, tvRegistry, pendingTokens, clickerSessionMap, SESSION_TTL, FIXED_ROOM }) {

    // [DASHBOARD] everything the dashboard touches requires authentication
    router.use(['/tv-dashboard', '/api/tvs', '/api/interactions', '/api/tv-command'], requireDashboardAuth);

    // Single owner of the OFFLINE / TV_OFF / TV_ON state (see tvState.js)
    const tvState = createTvState({ db, tvRegistry });


// ── RADIO FAVORITES ENDPOINT ────────────────────────────────
router.post('/radio-favorites', (req, res) => {
    const newStation = req.body;
    
    // 1. Get the country code from the station object (fallback to 'unknown')
    // Radio-browser API usually provides 'countrycode' (e.g., "PT", "BR")
    const countryCode = (newStation.countrycode || 'unknown').toLowerCase();
    
    // 2. Define the path: config/favorites/radios/pt.json
    const dirPath = path.join(__dirname, 'config', 'favorites', 'radios');
    const filePath = path.join(dirPath, `${countryCode}.json`);

    // 3. Ensure the folder structure exists
    if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
    }

    // 4. Read the specific country file
    fs.readFile(filePath, 'utf8', (err, data) => {
        let favorites = [];
        
        if (!err && data) {
            try {
                favorites = JSON.parse(data);
            } catch (parseErr) {
                favorites = [];
            }
        }

        // 5. Duplicate check within that country
        const exists = favorites.some(f => f.url_resolved === newStation.url_resolved);

        if (!exists) {
            favorites.push(newStation);
            fs.writeFile(filePath, JSON.stringify(favorites, null, 2), (writeErr) => {
                if (writeErr) {
                    console.error("[Radio Save] Write Error:", writeErr);
                    return res.status(500).json({ error: "Failed to save" });
                }
                res.json({ message: `Saved to ${countryCode}.json!` });
            });
        } else {
            res.status(400).json({ message: "Station already in favorites." });
        }
    });
});

router.get('/games-menu',    (req, res) => res.render('pages/games/games-menu'));
router.get('/quiz',          (req, res) => res.render('pages/games/quiz'));
router.get('/truth-or-myth', (req, res) => res.render('pages/games/truth-or-myth'));
router.get('/who-am-i',      (req, res) => res.render('pages/games/who-am-i'));
router.get('/this-or-that',  (req, res) => res.render('pages/games/this-or-that'));
router.get('/slither-io',  (req, res) => res.render('pages/games/slither-io'));
router.get('/clip-games', (req, res) => res.render('pages/games/clip-games')); 
router.get('/tv-clip-games', (req, res) => res.render('pages/games/tv-clip-games'));
// ── WATCH TOGETHER MENU ──────────────────────────────────────
router.get('/watch-together-menu', (req, res) => res.render('pages/watch-together/watch-together-menu'));

// ── KOSMI INTEGRATION ────────────────────────────────────────
router.get('/kosmi', (req, res) => {
    // 1. If a room parameter is provided, use it. Otherwise, default to your main room lobby code string
    const kosmiRoomId = req.query.room || 'your-default-lobby-id'; 
    
    // 2. Fetch the active TV network tracking pointers from the local session pool
    const currentSyncRoom = req.session.room || 'Lobby';
    const activeTvId      = req.session.tvId || '';

    res.render('pages/watch-together/kosmi', { 
        roomId: kosmiRoomId, 
        room: currentSyncRoom, 
        tvId: activeTvId
    });
});
///////////////////////////////////////////////////////77
router.get('/art-gallery', (req, res) => {
    res.render('pages/art-gallery', { 
        room: req.query.room || 'Lobby' 
    });
});
router.get('/art-menu', (req, res) => {
    res.render('pages/art-menu', { 
        room: req.query.room || 'Lobby' 
    });
});



// 1. Página principal de Freebies
router.get('/freebies', (req, res) => res.render('pages/freebies'));

// 2. API para listar os presentes (Gifts)
router.get('/api/freebies', async (req, res) => {
    try {
        // Usa a variável que já foi declarada no topo do ficheiro
        const items = await freebiesScraper.getGifts();
        res.json(items);
    } catch (err) {
        console.error('[Freebies Route] Error:', err.message);
        res.status(500).json({ error: err.message });
    }
});

// 3. API para extrair o Teleport (SLURL)
// CORRIGIDO: de 'routers' para 'router'
router.get('/api/freebies/teleport', async (req, res) => {
    try {
        const { articleUrl } = req.query;
        
        if (!articleUrl) {
            return res.status(400).json({ error: "URL do artigo em falta" });
        }

        // Não faças 'require' aqui dentro de novo. 
        // Usa a variável 'freebiesScraper' que já tens no topo do ficheiro.
        const slurl = await freebiesScraper.extractSlurl(articleUrl);

        if (slurl) {
            res.json({ teleportUrl: slurl });
        } else {
            res.json({ teleportUrl: null });
        }
    } catch (err) {
        console.error("ERRO NO TELEPORT SCRAPER:", err.message);
        res.status(500).json({ error: "Erro ao extrair o link de teleport" });
    }
});

// ============================================================
// ADD TO routes.js
// ============================================================

// ── LIVE TV PAGE ─────────────────────────────────────────────
router.get('/live-tv', (req, res) => {
    res.render('pages/live-tv', {
        targetID: req.query.genre || 'Live English News',
        scrollPos: req.query.scrollPos || 0,
        menu: req.query.menu || '/live-menu'
    });
});

router.get('/api/live-search', async (req, res) => {
    const query = req.query.q;
    // Call the updated getVideos with live=true
    const results = await youtubeScraper.getVideos(query, 'search', 50, true);
    res.json(results);
});


/////////////////////////////
// Rota para simular o comportamento da TV LSL
/*
router.post('/dev/mock-tv', (req, res) => {
    console.log("[DEV MODE] TV recebeu comando:", req.body);
    res.status(200).send("OK");
});
*/
router.get('/game-stream', (req, res) => {
    res.render('pages/game-stream');  // renders views/game-stream.ejs
    // OR if you serve EJS fragments directly as HTML:
    // res.sendFile(path.join(__dirname, 'views', 'game-stream.ejs'));
});
////////////////77
////////////////////////////////////////////////////
// Gera um token temporário só para a stream cam
router.get('/stream-cam', (req, res) => {
    const token = crypto.randomBytes(16).toString('hex');
    pendingTokens[token] = { 
        owner: 'stream-cam',
        object_id: 'stream-cam',
        expires: Date.now() + 5 * 60 * 1000 
    };
    // Redireciona para a página principal com o token no URL
    // O myScripts.js vai validar e permitir acesso normalmente
    res.redirect(`/?token=${token}&goto=stream-cam`);
});
router.get('/stream-cam-page', (req, res) => {
    const room = req.query.room || 'Lobby';
    res.render('pages/stream-cam', { room });
});



    /////////////////////////////////////////////////
    // GET /api/tvs  [DASHBOARD] explicit columns: never expose the TV callback url or ip
    router.get('/api/tvs', (req, res) => {
        try {
            // last_clicker = who last clicked the TV (rezz/reset events are ignored: they are logged with the owner)
            const rows = db.prepare(`SELECT object_id, status, power, online, serial, owner, land, room, last_seen,
                                            (SELECT i.clicker FROM interactions i
                                              WHERE i.object_id = tv_registry.object_id
                                                AND i.clicker IS NOT NULL AND i.clicker NOT IN ('', 'Unknown')
                                                AND UPPER(COALESCE(i.status, '')) NOT IN ('REZZ', 'RESET')
                                              ORDER BY i.timestamp DESC, i.id DESC LIMIT 1) AS clicker,
                                            (SELECT COUNT(DISTINCT i2.clicker) FROM interactions i2
                                              WHERE i2.object_id = tv_registry.object_id
                                                AND i2.clicker IS NOT NULL AND i2.clicker NOT IN ('', 'Unknown')
                                                AND UPPER(COALESCE(i2.status, '')) NOT IN ('REZZ', 'RESET')) AS clicker_count
                                     FROM tv_registry ORDER BY last_seen DESC`).all();
            res.json(rows);
        } catch (err) {
            console.error('[API] /api/tvs:', err.message);
            res.status(500).json({ error: 'Database error' });
        }
    });

    // GET /api/interactions  (?limit=100&offset=0, limit capped at 500)  [DASHBOARD] url column omitted
    router.get('/api/interactions', (req, res) => {
        const limit  = Math.min(Math.max(parseInt(req.query.limit, 10) || 200, 1), 500);
        const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
        try {
            const rows = db.prepare(`SELECT timestamp, owner, creator, clicker, status, land_name, land_id, pos, object_id, serial
                                     FROM interactions ORDER BY timestamp DESC LIMIT ? OFFSET ?`).all(limit, offset);
            res.json(rows);
        } catch (err) {
            console.error('[API] /api/interactions:', err.message);
            res.status(500).json({ error: 'Database error' });
        }
    });

    // GET /api/interactions/count  [DASHBOARD] real total for the stats card
    router.get('/api/interactions/count', (req, res) => {
        try {
            const row = db.prepare(`SELECT COUNT(*) AS count FROM interactions`).get();
            res.json({ count: row.count });
        } catch (err) {
            console.error('[API] /api/interactions/count:', err.message);
            res.status(500).json({ error: 'Database error' });
        }
    });

    // GET /api/tvs/:id/history  [DASHBOARD] one TV: recent events, event counts, clickers and an estimate of the
    // hours it was ON per day (last 7 UTC days). The estimate comes from TV_ON / TV_OFF / rezz / reset events only:
    // an OFFLINE period that never produced an event is not visible in the history.
    router.get('/api/tvs/:id/history', (req, res) => {
        const id = String(req.params.id || '');
        if (!/^[0-9a-f-]{8,64}$/i.test(id)) return res.status(400).json({ error: 'Invalid id' });
        try {
            const tv = db.prepare(`SELECT object_id, status, power, online, serial, owner, land, room, last_seen
                                   FROM tv_registry WHERE object_id = ?`).get(id);
            if (!tv) return res.status(404).json({ error: 'TV not found' });

            const events = db.prepare(`SELECT timestamp, status, clicker FROM interactions
                                       WHERE object_id = ? ORDER BY timestamp DESC, id DESC LIMIT 40`).all(id);

            const counts = { on: 0, off: 0, rezz: 0, reset: 0 };
            db.prepare(`SELECT UPPER(COALESCE(status, '')) AS s, COUNT(*) AS c FROM interactions
                        WHERE object_id = ? GROUP BY UPPER(COALESCE(status, ''))`).all(id).forEach(r => {
                if (r.s === 'TV_ON') counts.on = r.c;
                else if (r.s === 'TV_OFF') counts.off = r.c;
                else if (r.s === 'REZZ') counts.rezz = r.c;
                else if (r.s === 'RESET') counts.reset = r.c;
            });

            const clickers = db.prepare(`SELECT clicker AS name, COUNT(*) AS clicks, MAX(timestamp) AS last
                                         FROM interactions
                                         WHERE object_id = ? AND clicker IS NOT NULL AND clicker NOT IN ('', 'Unknown')
                                           AND UPPER(COALESCE(status, '')) NOT IN ('REZZ', 'RESET')
                                         GROUP BY clicker ORDER BY clicks DESC, last DESC LIMIT 10`).all(id);

            // hours ON per day, 7 UTC days ending today
            const DAY = 86400000;
            const toMs  = t => Date.parse(String(t).replace(' ', 'T') + 'Z');
            const toSql = ms => new Date(ms).toISOString().replace('T', ' ').slice(0, 19);
            const now   = Date.now();
            const d0    = new Date(); d0.setUTCHours(0, 0, 0, 0);
            const start = d0.getTime() - 6 * DAY;
            const hours = [0, 0, 0, 0, 0, 0, 0];
            const addOn = (a, b) => {
                let t = Math.max(a, start);
                const end = Math.min(b, now);
                while (t < end) {
                    const di = Math.floor((t - start) / DAY);
                    if (di > 6) break;
                    const seg = Math.min(end, start + (di + 1) * DAY) - t;
                    if (seg <= 0) break;
                    hours[di] += seg / 3600000;
                    t += seg;
                }
            };
            const prev = db.prepare(`SELECT status FROM interactions WHERE object_id = ? AND timestamp < ?
                                     AND UPPER(COALESCE(status, '')) IN ('TV_ON', 'TV_OFF', 'REZZ', 'RESET')
                                     ORDER BY timestamp DESC, id DESC LIMIT 1`).get(id, toSql(start));
            let on = !!prev && String(prev.status).toUpperCase() === 'TV_ON';
            let cursor = start;
            db.prepare(`SELECT timestamp, status FROM interactions WHERE object_id = ? AND timestamp >= ?
                        AND UPPER(COALESCE(status, '')) IN ('TV_ON', 'TV_OFF', 'REZZ', 'RESET')
                        ORDER BY timestamp ASC, id ASC`).all(id, toSql(start)).forEach(e => {
                const t = toMs(e.timestamp);
                if (on) addOn(cursor, t);
                cursor = t;
                on = String(e.status).toUpperCase() === 'TV_ON';
            });
            if (on) {   // still ON after the last event: until now if the TV is ON, otherwise until it was last seen
                const until = tv.status === 'TV_ON' ? now : (tv.last_seen ? toMs(tv.last_seen) : cursor);
                addOn(cursor, until);
            }
            const daily = hours.map((h, i) => ({ day: new Date(start + i * DAY).toISOString().slice(0, 10), hours: Math.round(h * 10) / 10 }));

            res.json({ tv, events, counts, clickers, daily });
        } catch (err) {
            console.error('[API] /api/tvs/:id/history:', err.message);
            res.status(500).json({ error: 'Database error' });
        }
    });

    // GET /api/interactions/clicker?name=...  [DASHBOARD] what one person touched: clicks, first/last, and the TVs
    router.get('/api/interactions/clicker', (req, res) => {
        const name = String(req.query.name || '').trim().slice(0, 100);
        if (!name) return res.status(400).json({ error: 'name is required' });
        try {
            const where = `clicker = ? COLLATE NOCASE AND UPPER(COALESCE(status, '')) NOT IN ('REZZ', 'RESET')`;
            const tot = db.prepare(`SELECT COUNT(*) AS clicks, MIN(timestamp) AS first, MAX(timestamp) AS last
                                    FROM interactions WHERE ${where}`).get(name);
            const tvs = db.prepare(`SELECT object_id, COUNT(*) AS clicks, MAX(timestamp) AS last
                                    FROM interactions WHERE ${where} GROUP BY object_id ORDER BY clicks DESC`).all(name);
            res.json({ name, clicks: tot.clicks, first: tot.first, last: tot.last, tvs });
        } catch (err) {
            console.error('[API] /api/interactions/clicker:', err.message);
            res.status(500).json({ error: 'Database error' });
        }
    });

    // POST /api/tvs/cleanup  [DASHBOARD] manual database clean-up.
    // body: { dryRun, offlineDays, interactionsDays }. A field that is null or missing skips that part.
    // dryRun defaults to true (only counts). Covered by requireDashboardAuth through the '/api/tvs' prefix.
    router.post('/api/tvs/cleanup', (req, res) => {
        // A JSON content type cannot be sent by a plain cross-site <form>, so this blocks CSRF.
        if (!req.is('json')) return res.status(415).json({ error: 'JSON body required' });

        const toDays = v => (v === null || v === undefined || v === '') ? null : Number(v);
        const offlineDays      = toDays(req.body.offlineDays);
        const interactionsDays = toDays(req.body.interactionsDays);
        const valid = d => d === null || (Number.isInteger(d) && d >= 0 && d <= 3650);
        if (!valid(offlineDays) || !valid(interactionsDays)) {
            return res.status(400).json({ error: 'Invalid number of days' });
        }
        const dryRun = req.body.dryRun !== false;

        try {
            // Only TVs that are NOT online are ever removed.
            const tvWhere = `COALESCE(online, 0) = 0 AND (last_seen IS NULL OR last_seen < datetime('now', ?))`;
            const intWhere = `timestamp < datetime('now', ?)`;
            const tvArg  = `-${offlineDays} days`;
            const intArg = `-${interactionsDays} days`;

            const tvIds = offlineDays === null ? [] :
                db.prepare(`SELECT object_id FROM tv_registry WHERE ${tvWhere}`).all(tvArg).map(r => r.object_id);
            const intCount = interactionsDays === null ? 0 :
                db.prepare(`SELECT COUNT(*) AS c FROM interactions WHERE ${intWhere}`).get(intArg).c;

            if (dryRun) return res.json({ dryRun: true, tvs: tvIds.length, interactions: intCount });

            let tvDel = 0, intDel = 0;
            db.transaction(() => {
                if (offlineDays !== null)      tvDel  = db.prepare(`DELETE FROM tv_registry WHERE ${tvWhere}`).run(tvArg).changes;
                if (interactionsDays !== null) intDel = db.prepare(`DELETE FROM interactions WHERE ${intWhere}`).run(intArg).changes;
            })();

            // Drop the same TVs (and their roomId aliases) from the in-memory registry.
            const gone = new Set(tvIds);
            Object.keys(tvRegistry).forEach(k => {
                if (gone.has(k) || gone.has(tvRegistry[k]?.object_id_ref)) delete tvRegistry[k];
            });

            if (tvDel + intDel > 0) {
                try { db.exec('VACUUM'); } catch (e) { console.warn('[Cleanup] VACUUM skipped:', e.message); }
            }
            console.log(`[Cleanup] Dashboard clean-up: removed ${tvDel} TVs and ${intDel} interactions.`);
            res.json({ dryRun: false, tvs: tvDel, interactions: intDel });
        } catch (err) {
            console.error('[API] /api/tvs/cleanup:', err.message);
            res.status(500).json({ error: 'Database error' });
        }
    });

    // POST /api/tv-command/nearby  [DASHBOARD] the server calls the TV, the browser never sees its url
    router.post('/api/tv-command/nearby', async (req, res) => {
        const object_id = req.body && req.body.object_id;
        if (typeof object_id !== 'string' || !object_id || object_id.length > 64) {
            return res.status(400).json({ error: 'Missing or invalid object_id' });
        }

        let url = Object.prototype.hasOwnProperty.call(tvRegistry, object_id) ? tvRegistry[object_id].url : null;
        if (!url) {
            try { url = db.prepare(`SELECT url FROM tv_registry WHERE object_id = ?`).get(object_id)?.url; }
            catch (_) { /* ignore, handled below */ }
        }
        if (!url) return res.status(404).json({ error: 'TV not found or no URL registered' });

        try {
            const r = await axios.post(url, 'get_nearby|', {
                headers: { 'Content-Type': 'text/plain' },
                timeout: 5000,
                responseType: 'text',
                transformResponse: x => x
            });
            const text   = String(r.data || '').trim();
            const people = (!text || text === 'None') ? [] : text.split(',').map(s => s.trim()).filter(Boolean);
            res.json({ people });
        } catch (err) {
            console.error(`[Command] nearby failed for TV ${object_id}:`, err.message);
            res.status(502).json({ error: 'TV unreachable' });
        }
    });

    /////////////////////////////////////////////////
    // TV COMMAND ENDPOINTS
    // POST /api/tv-command/reset
    router.post('/api/tv-command/reset', async (req, res) => {
        const { object_id } = req.body;
        
        if (!object_id) {
            return res.status(400).json({ error: 'Missing object_id' });
        }

        const tv = tvRegistry[object_id];
        if (!tv || !tv.url) {
            return res.status(404).json({ error: 'TV not found or no URL registered' });
        }

        try {
            console.log(`[Command] Sending RESET to TV ${object_id} at ${tv.url}`);
            await axios.post(tv.url, 'fullreset|', {
                headers: { 'Content-Type': 'text/plain' },
                timeout: 5000
            });
            
            res.json({ success: true, message: `Reset command sent to TV ${object_id}` });
        } catch (error) {
            console.error(`[Command] Failed to reset TV ${object_id}:`, error.message);
            res.status(500).json({ error: 'Failed to send reset command', details: error.message });
        }
    });

    // POST /api/tv-command/kill
    router.post('/api/tv-command/kill', async (req, res) => {
        const { object_id } = req.body;
        
        if (!object_id) {
            return res.status(400).json({ error: 'Missing object_id' });
        }

        const tv = tvRegistry[object_id];
        if (!tv || !tv.url) {
            return res.status(404).json({ error: 'TV not found or no URL registered' });
        }

        try {
            console.log(`[Command] Sending KILL to TV ${object_id} at ${tv.url}`);
            await axios.post(tv.url, 'kill|', {
                headers: { 'Content-Type': 'text/plain' },
                timeout: 5000
            });
            
            // Update registry to mark as offline (DB, memory and roomId aliases)
            tvState.setTvState(object_id, { online: 0 });
            
            // Emit update to connected clients
            io.emit('tv_registered', { 
                object_id: object_id, 
                id: object_id, 
                location: tv.land,
                status: "OFFLINE",
                state: 'OFFLINE'
            });
            
            res.json({ success: true, message: `Kill command sent to TV ${object_id}` });
        } catch (error) {
            console.error(`[Command] Failed to kill TV ${object_id}:`, error.message);
            res.status(500).json({ error: 'Failed to send kill command', details: error.message });
        }
    });

    // POST /api/tv-command/custom
    router.post('/api/tv-command/custom', async (req, res) => {
        const { object_id, command } = req.body;
        
        if (!object_id || !command) {
            return res.status(400).json({ error: 'Missing object_id or command' });
        }

        const tv = tvRegistry[object_id];
        if (!tv || !tv.url) {
            return res.status(404).json({ error: 'TV not found or no URL registered' });
        }

        try {
            console.log(`[Command] Sending custom command "${command}" to TV ${object_id} at ${tv.url}`);
            await axios.post(tv.url, command, {
                headers: { 'Content-Type': 'text/plain' },
                timeout: 5000
            });
            
            res.json({ success: true, message: `Command "${command}" sent to TV ${object_id}` });
        } catch (error) {
            console.error(`[Command] Failed to send command to TV ${object_id}:`, error.message);
            res.status(500).json({ error: 'Failed to send custom command', details: error.message });
        }
    });

    /////////////////////////////////////////////////
    // REGISTER ENDPOINT (LSL Handshake)
router.post('/register', async (req, res) => {
    const {
        secret, owner, creator, clicker, status, land_name,
        land_id, pos, object_id, serial, url
    } = req.body;

    const tvIp = tvRegistry[object_id]?.ip || req.ip;

    console.log("***************************************");
    console.log(`[Register] object_id: ${object_id} | owner: ${owner} | status: ${status}`);
    // A script RESET behaves like a rezz for the TV state (online, screen off); the history keeps the RESET label.
    const eventStatus = String(status).toUpperCase() === 'RESET' ? 'REZZ' : status;
    console.log("***************************************");

    // 1. VALIDAÇÃO DO SEGREDO
    if (secret !== MY_SECRET) {
        console.warn(`[Security] Denied register attempt`);
        return res.status(403).send("Denied");
    }

    // 2. HISTÓRICO DE INTERAÇÕES (DB)
    try {
        db.prepare(`INSERT INTO interactions (owner, creator, clicker, status, land_name, land_id, pos, object_id, serial, url)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
          .run(owner, creator, clicker, status, land_name, land_id, pos, object_id, serial, null); // [SECURITY] never store the TV callback url in the history table
    } catch (err) { console.error("[Interactions] DB Error:", err.message); }

    // 3. MAPEAMENTO DE SESSÃO
    if (clicker && clicker !== "Unknown" && object_id) {
        clickerSessionMap.set(clicker, {
            object_id,
            expires: Date.now() + SESSION_TTL
        });
    }

    // 4. TRATAMENTO DE TV_OFF (Caso a TV esteja desligando)
    if (!object_id || !url || status === 'TV_OFF') {
        console.log(`[Registry] TV_OFF or no URL — cleaning up for ${object_id}`);
        if (object_id) {
            tvRegistry[object_id] = { url, status, serial, owner, land_name, land_id, land: land_name, room: `room_${land_id}`, ip: tvIp };
            _upsertTv(db, { object_id, status, serial, url, owner, land_name, land_id, ip: tvIp });
            // The TV script itself just called us, so it is alive. `power` is what it reported.
            const state = tvState.setTvState(object_id, { online: 1, power: powerFromEvent(eventStatus) });

            // Remove any roomId aliases pointing to this TV
            Object.keys(tvRegistry).forEach(k => {
                if (k !== object_id && tvRegistry[k]?.object_id_ref === object_id) {
                    delete tvRegistry[k];
                }
            });
            io.emit('tv_registered', { object_id, id: object_id, location: land_name, status: "OFFLINE", state, power: tvRegistry[object_id].power });
        }
        return res.status(200).json({ status: "success", target_id: object_id });
    }

    // 5. CALLBACK À TV (VERIFICAÇÃO)
    try {
        console.log(`[Verify] Calling back TV ${object_id} at ${url}`);

        const verifyResponse = await axios.post(url, `verify|${MY_SECRET}:${creator}`, {
            headers: { 'Content-Type': 'text/plain' },
            timeout: 10000
        });

        if (verifyResponse.data !== 'VERIFIED') {
            console.warn(`[Verify] ❌ TV ${object_id} not verified:`, verifyResponse.data);
            return res.status(403).send("Verification failed");
        }

        console.log(`[Verify] ✅ TV ${object_id} verified OK`);

        // 6. REGISTO EM MEMÓRIA E PERSISTÊNCIA
        tvRegistry[object_id] = { url, status, serial, owner, land: land_name, room: `room_${land_id}`, ip: tvIp };
        _upsertTv(db, { object_id, status, serial, url, owner, land_name, land_id, ip: tvIp });
        // Verified and reachable now; power comes from the event (TV_ON -> ON, TV_OFF/rezz -> OFF).
        const state = tvState.setTvState(object_id, { online: 1, power: powerFromEvent(eventStatus) });

        // 7. EMIT SOCKET (Aqui a bolinha fica verde no Front-end)
        io.emit('tv_registered', { 
            object_id: object_id, 
            id: object_id, 
            location: land_name,
            status: "ONLINE",
            state,
            power: tvRegistry[object_id].power
        });

        if (clicker && clicker !== "Unknown") {
            io.to(FIXED_ROOM).emit('tv_registered', { clicker, object_id });
        }

        // 8. GERA TOKEN E ROOM ID PARA A SESSÃO
        const token  = crypto.randomBytes(16).toString('hex');
        const roomId = crypto.randomBytes(8).toString('hex');
        pendingTokens[token] = { object_id, owner, roomId, expires: Date.now() + 120000 };

        // Keep roomId → object_id entry so check-status works for shared URLs
        tvRegistry[roomId] = { ...tvRegistry[object_id], object_id_ref: object_id };

        console.log(`[Token] Generated for ${object_id}: ${token} | room: ${roomId}`);

        return res.status(200).json({ 
            status:    "success", 
            target_id: object_id, 
            token:     token,
            room:      roomId
        });

    } catch (err) {
        console.warn(`[Verify] ❌ TV ${object_id} unreachable:`, err.message);
        return res.status(403).send("Verification failed - TV unreachable");
    }
});

    /////////////////////////////////////////////////
    // VALIDATE TOKEN
    router.get('/validate-token', (req, res) => {
        const { token } = req.query;

        if (!token || !pendingTokens[token]) {
            return res.status(403).json({ valid: false });
        }

        if (Date.now() > pendingTokens[token].expires) {
            delete pendingTokens[token];
            return res.status(403).json({ valid: false, reason: "expired" });
        }

        const entry = pendingTokens[token];
        delete pendingTokens[token];

        res.status(200).json({ valid: true, object_id: entry.object_id, owner: entry.owner });
    });

    /////////////////////////////////////////////////
    // GET SESSION ID
    router.get('/get-session-id', (req, res) => {
        const clicker = req.query.clicker;

        if (!clicker) return res.status(400).json({ error: "Missing clicker param" });

        const session = clickerSessionMap.get(clicker);

        if (!session || Date.now() > session.expires) {
            clickerSessionMap.delete(clicker);
            return res.status(404).json({ error: "No active session" });
        }

        res.json({ target_id: session.object_id });
    });

    /////////////////////////////////////////////////
    // ACTIVATE (legacy — keeps compatibility)
    let activeTvs    = {};
    let global_TV_Url;

    router.post('/activate', (req, res) => {
        const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
        const { TV_url, clicker } = req.body;
        global_TV_Url = TV_url;
        activeTvs[ip] = TV_url;
        console.log(`[Status] TV de ${clicker} pronta na URL ${TV_url}`);
        res.sendStatus(200);
    });

    // SEND COMMAND
    // ✅ Fixed: prefers object_id lookup in tvRegistry; falls back to global_TV_Url for legacy clients
router.post('/send-command', (req, res) => {
    const { command, value } = req.body;
    
    // Recupera o ID da TV que associamos na sessão lá no GET /
    const tvId = req.session.activeTvId;

    if (!tvId || !tvRegistry[tvId]) {
        console.error("[Command] Tentativa de comando sem sessão ativa.");
        return res.status(401).json({ error: "Nenhuma TV vinculada a esta sessão" });
    }

    const tvUrl = tvRegistry[tvId].url;

    axios.post(tvUrl, `${command}|${value}`, {
        headers: { 'Content-Type': 'text/plain' },
        timeout: 15000
    })
    .then(() => res.json({ success: "ok" }))
    .catch(err => {
        console.error(`[Command] Erro ao enviar para TV ${tvId}:`, err.message);
        res.status(500).json({ error: "TV offline ou inalcançável" });
    });
});
/////////////////////////////////////////
// Dentro do module.exports = function createRouter(...)
// A rota deve ser adicionada dentro do module.exports do createRouter
router.get('/check-room/:roomId', (req, res) => {
    // No Express, usamos req.params para parâmetros de rota (:roomId)
    const roomId = req.params.roomId; 

    // Verificamos na base de dados (db) se essa TV existe e está ONLINE
    try {
        const row = db.prepare(`SELECT object_id FROM tv_registry WHERE object_id = ? AND online = 1`).get(roomId);
        return res.json({ active: !!row });
    } catch (err) {
        console.error("Erro ao verificar sala:", err);
        return res.status(500).json({ active: false });
    }
});
////////////////////////////////////////
// check tv status
router.get('/check-status/:id', (req, res) => {
    const tvId = req.params.id;
    const tv = tvRegistry[tvId];

    console.log(`[check-status] id=${tvId} | found=${!!tv} | status=${tv?.status}`);

    // Browser access needs the TV reachable AND switched on (derived state TV_ON).
    if (tv && tv.status === 'TV_ON') {
        console.log(`Status da TV ${tvId}: ${tv.status}`);
        return res.json({ online: true, location: tv.land, state: tv.status });
    }

    res.json({ online: false, state: tv ? tv.status : 'OFFLINE' });
});
    ///////////////////////////////////////////////////////
    // MAIN PAGE
// ── MAIN PAGE ────────────────────────────────────────────────
router.get('/', (req, res) => {
    const tvId = req.query.id || req.query.token;

    if (tvId) {
        req.session.activeTvId = pendingTokens[tvId] ? pendingTokens[tvId].object_id : tvId;
        console.log(`[Session] TV vinculada: ${req.session.activeTvId}`);
    }

    const activeTvId = req.session.activeTvId;
    const room = req.query.room || activeTvId || 'Lobby';

    // Encontrar o nome de quem clicou (Sessão ou Query string)
    let clickerName = '';
    if (activeTvId) {
        for (const [name, sess] of clickerSessionMap.entries()) {
            if (sess.object_id === activeTvId) {
                clickerName = name;
                break;
            }
        }
    }
    if (!clickerName && req.query.clicker) {
        clickerName = req.query.clicker;
    }

    // 🔍 Obter o owner a partir do registo da TV em memória
    let ownerName = '';
    if (activeTvId && tvRegistry[activeTvId]) {
        ownerName = tvRegistry[activeTvId].owner || '';
    }

    // Renderizar a página passando também o owner
    res.render('pages/index', {
        tvId: activeTvId,
        room,
        clicker: clickerName,
        owner: ownerName
    });
});

    router.get('/tv-dashboard', (req, res) => res.render('pages/tv-dashboard'));

    ////////////////////////////////////////////////////////////////////////////
    // RADIOS
    router.get('/radios/radios-menu',          (req, res) => res.render('pages/radios/radios-menu'));
    router.get('/radios/sl-radio',      (req, res) => res.render('pages/radios/sl-radio'));
    router.get('/radios/inter-radio',   (req, res) => res.render('pages/radios/inter-radio'));
    router.get('/radios/pt',            (req, res) => res.render('pages/radios/pt'));


    //////////////////////////////////////////////////////////////////////////
    // MUSIC
    router.get('/music-menu', (req, res) => res.render('pages/music/music-menu'));

    router.get('/music-grid', async (req, res) => {
        const query     = req.query.genre || req.query.q || 'Blues';
        const mainTitle     = req.query.title || req.query.q || 'Not Set';
        const scrollPos = req.query.scrollPos || 0;
        const menu      = req.query.menu || '/music-menu';

        try {
            const musicResults  = await ytMusicScraper.getMusic(query);
            const playableMusic = musicResults;

            res.render('pages/generic_grid', {
                title:       mainTitle,
                type:        "music",
                searchQuery: query,
                scrollPos,
                menu,
                req,
                results: playableMusic.map(m => ({
                    id:        m.videoId,
                    title:     m.title,
                    thumbnail: m.thumbnail,
                    subtitle:  m.subtitle,
                    badge:     "MUSIC"
                }))
            });
        } catch (err) {
            console.error("❌ Music Route Error:", err);
            res.status(500).send("Error loading music.");
        }
    });

    //////////////////////////////////////////////////////////////////////////
    // MOVIES
    router.get('/movies-menu', (req, res) => res.render('pages/movies/movies-menu'));

    router.get('/movies-grid', async (req, res) => {
    const mainTitle= req.query.title || req.query.q || 'Not Set';
    const query = req.query.genre || req.query.tag || 'Trending';
    const menu = req.query.menu || '/movies-menu';
    const scrollPos = req.query.scrollPos || 0;

    // 2. Determine the Mode
    // Logic: check 'mode' param first, then fallback to 'isChannel' boolean
    let mode = 'search';
    if (req.query.mode === 'playlist' || req.query.isPlaylist === 'true') {
        mode = 'playlist';
    } else if (req.query.isChannel === 'true') {
        mode = 'channel';
    }

    try {
        // 3. Fetch data using the mode ('search', 'channel', or 'playlist')
        const results = await youtubeScraper.getVideos(query, mode);

        // 4. Render the generic grid
        res.render('pages/generic_grid', {
            title: mainTitle,
            type: "movies",
            searchQuery: query,
            menu,
            scrollPos, 
            results: results.map(v => ({
                id: v.videoId,
                title: v.title,
                thumbnail: v.thumbnail, 
                subtitle: v.channel, 
                badge: mode === 'playlist' ? "PLAYLIST" : "YT" 
            }))
        });
    } catch (err) {
        console.error("❌ Unified Route Error:", err.message);
        res.status(500).send("Error loading YouTube content");
    }
    });

    ///////////////////////////////////////////////////////////////////
    // YOUTUBE
    router.get('/youtube-menu', (req, res) => {
        res.render('pages/youtube/youtube-menu', { title: "YouTube Search", req });
    });

    router.get('/youtube-grid', async (req, res) => {
        // 1. Capture all parameters
        const query = req.query.genre || req.query.tag || 'Trending';
        const mainTitle     = req.query.title || req.query.q || 'Not Set';
        const menu = req.query.menu || '/youtube-menu';
        const scrollPos = req.query.scrollPos || 0;

        // 2. Determine the Mode
        // Logic: check 'mode' param first, then fallback to 'isChannel' boolean
        let mode = 'search';
        if (req.query.mode === 'playlist' || req.query.isPlaylist === 'true') {
            mode = 'playlist';
        } else if (req.query.isChannel === 'true') {
            mode = 'channel';
        }

        try {
            // 3. Fetch data using the mode ('search', 'channel', or 'playlist')
            const results = await youtubeScraper.getVideos(query, mode);

            // 4. Render the generic grid
            res.render('pages/generic_grid', {
                title: mainTitle,
                type: "youtube",
                searchQuery: query,
                mode:mode,
                menu,
                scrollPos, 
                results: results.map(v => ({
                    id: v.videoId,
                    title: v.title,
                    thumbnail: v.thumbnail, 
                    subtitle: v.channel, 
                    badge: mode === 'playlist' ? "PLAYLIST" : "YT" 
                }))
            });
        } catch (err) {
            console.error("❌ Unified Route Error:", err.message);
            res.status(500).send("Error loading YouTube content");
        }
    });

    router.get('/api/quota', (req, res) => {
        const quotaPath = path.join(__dirname, 'cache/youtube/quota.json');
        if (!fs.existsSync(quotaPath)) return res.json({ used: 0, remaining: 10000 });
        const q = JSON.parse(fs.readFileSync(quotaPath, 'utf8'));
        res.json({ used: q.used, remaining: 10000 - q.used, date: q.date });
    });

    ///////////////////////////////////////////////////////////////////
    // SEVERAL ENDPOINTS
    router.get('/api/backgrounds', (req, res) => {
        const dir = path.join(__dirname, 'backgrounds');
        fs.readdir(dir, (err, files) => {
            if (err) return res.status(500).send([]);
            const images = files
                .filter(f => /\.(jpg|jpeg|png|webp)$/i.test(f))
                .map(f => '/backgrounds/' + f);
            res.json(images);
        });
    });

    router.get('/help',     (req, res) => res.render('pages/help'));
    router.get('/browsers', (req, res) => res.render('pages/browsers'));


router.get('/settings', (req, res) => {
    // 1. Busca o ID gravado na sessão do navegador
    const tvId = req.session.activeTvId;
    console.log(req.session.activeTvId)

    console.log(`[Settings] Sessão ID: ${req.sessionID} | TV Vinculada: ${tvId}`);

    // 2. Verifica se o ID existe e se a TV ainda está no registro (memória)
    if (tvId && tvRegistry[tvId]) {
        // Use 'pages/settings' se o arquivo estiver na pasta views/pages/
        res.render('pages/settings', { 
            tvId: tvId,
            dados: tvRegistry[tvId]
        });
    } else {
        console.warn(`[Settings] Acesso negado ou sessão expirada para IP: ${req.ip}`);
        // Renderiza a página com tvId null para mostrar mensagem de "Offline" ou "Reconecte"
        res.render('pages/settings', { tvId: null, dados: null });
    }
});

////////////////////////////////////////////////////////////////////////////////////
// CHESS
router.get('/chess', (req, res) => res.render('pages/games/chess'));


///////////////////////////////////////////////////////////////////////////////
// FLICKR ENDPOINTS 
// 1. open normal flickr
router.get('/flickr', (req, res) => {
    res.render('pages/flickr/flickr', {
        theme: 'goldenrod'
    });
});
// 2. open erotic flickr
router.get('/flickr-erotic', (req, res) => {
    res.render('pages/flickr/flickr-erotic', {
        theme: 'goldenrod'
    });
});
// 3. flickr search by Tag
router.get('/api/flickr/search', async (req, res) => {
    try {
        const input = (req.query.tags || '').trim();

        const isFlickrUrl = /^https?:\/\/(www\.)?flickr\.com\/photos\//i.test(input);

        if (isFlickrUrl) {

            // 🚨 1. WITH URLs (your case)
            const isWithUrl = /\/with\/\d+/i.test(input);
            if (isWithUrl) {
                const photoId = input.match(/\/with\/(\d+)/i)?.[1];

                console.log('[Flickr] WITH URL detected:', photoId);

                // best fallback: treat as search OR ignore user lookup entirely
                return res.json(await flickrController.searchPhotos(photoId));
            }

            // 🚨 2. PHOTO URL
            const isPhotoUrl = /\/photos\/[^\/]+\/\d+$/i.test(input);
            if (isPhotoUrl) {
                const photoId = input.match(/\/(\d+)$/)?.[1];

                console.log('[Flickr] PHOTO URL detected:', photoId);

                return res.json(await flickrController.searchPhotos(photoId));
            }

            // 👤 3. USER URL
            const userId = await flickrController.resolveUserId(input);

            if (!userId) {
                console.log('[Flickr Route] User not found:', input);
                return res.json([]);
            }

            return res.json(await flickrController.getChannelPhotos(userId));
        }

        // 🔎 normal search
        return res.json(await flickrController.searchPhotos(input));

    } catch (err) {
        console.error('[Flickr Route]', err.response?.data || err.message);
        return res.status(500).json([]);
    }
});
// 4. flickr search by Channel Id
router.get('/api/flickr/channel/:userId', async (req, res) => {
    try {
        const userId = req.params.userId;
        // Chama o controller que você já tem para buscar as fotos
        const photos = await flickrController.getChannelPhotos(userId); 
        res.json(photos);
    } catch (error) {
        console.error("Erro na rota de canal:", error.message);
        res.status(500).json({ error: "Erro ao buscar fotos do canal" });
    }
});
// 5. flickr search by User Album Id
router.get('/api/flickr/albums/:userId', async (req, res) => {
    const albums = await flickrController.getUserAlbums(req.params.userId);
    res.json(albums);
});
// 6. flickr search User Album Photos
router.get('/api/flickr/album-photos/:photosetId/:userId', async (req, res) => {
    const photos = await flickrController.getAlbumPhotos(req.params.photosetId, req.params.userId);
    res.json(photos);
});
// 7. flickr search by Group Id
router.get('/api/flickr/group/:groupId', async (req, res) => {
    const photos = await flickrController.getGroupPhotos(req.params.groupId);
    res.json(photos);
});
///////////////////////////////////////////////////////////
// FLICKR FAVORITES
router.get('/api/favorites', async (req, res) => {
    try {

        const fs = require('fs').promises; 
        const data = await fs.readFile(flickrFav, 'utf8');
        res.json(JSON.parse(data));

    } catch (err) {
        console.error("ERRO NO GET FAVORITES:", err.message);
        res.status(500).json({}); 
    }
});
router.get('/api/favorites2', async (req, res) => {
    try {

        const fs = require('fs').promises; 
        const data = await fs.readFile(flickrArt, 'utf8');
        res.json(JSON.parse(data));

    } catch (err) {
        console.error("ERRO NO GET FAVORITES:", err.message);
        res.status(500).json({}); 
    }
});
router.get('/api/flickr-eroticFav', async (req, res) => {
    try {

        const fs = require('fs').promises; 
        const data = await fs.readFile(flickrErotic, 'utf8');
        res.json(JSON.parse(data));

    } catch (err) {
        console.error("ERRO NO GET FAVORITES:", err.message);
        res.status(500).json({}); 
    }
});
///////////////////////////////////////////////////////////////////
// XXX ENDPOINTS
    router.get('/xxx-check',    (req, res) => res.render('pages/xxx/xxx-check'));
    router.get('/xxx-index',    (req, res) => res.render('pages/xxx/xxx-index'));
    router.get('/xxx-browsers', (req, res) => res.render('pages/xxx/xxx-browsers'));

    router.get('/xvideos-grid', async (req, res) => {
    // 1. Pegamos a tag da URL ou usamos 'Hardcore' como padrão
    const { tag = 'Hardcore' } = req.query; 
    
    // 2. Caminho para o seu novo arquivo de favoritos
    const xxxFavPath = path.join(__dirname, 'config/xxx-fav.json'); 

    let XXX_CATEGORIES = [];

    try {
        // 3. Carregar as categorias do JSON (Isso substitui o getCategories que deu erro)
        if (fs.existsSync(xxxFavPath)) {
            const rawData = fs.readFileSync(xxxFavPath, 'utf8');
            const favs = JSON.parse(rawData);
            XXX_CATEGORIES = favs.map(f => f.tag || f.name);
        } else {
            // Se o arquivo não existir, usamos estas para não quebrar a tela
            XXX_CATEGORIES = ["Hardcore", "Amateur", "Anal", "Asian"];
        }

        // 4. CHAMADA AO SCRAPER (Atenção ao nome da variável!)
        // Note que aqui usamos APENAS o getVideos, que é o que você já tinha funcionando
       
        const videos = await xvideosScraper.getVideos(tag);

        // 5. Renderizar a página
        res.render('pages/xxx/xvideos', { 
            videos, 
            tag, 
            XXX_CATEGORIES 
        });

    } catch (err) {
        console.error('[XXX Route] Erro Crítico:', err);
        res.status(500).send('Erro ao carregar vídeos: ' + err.message);
    }
    });

    router.get('/get-xxx-stream', async (req, res) => {
        const streamUrl = await xvideosScraper.getStream(req.query.url);
        if (streamUrl) return res.json({ streamUrl });
        res.status(500).send();
    });

    router.get('/xxx-player', (req, res) => {
        res.render('pages/xxx/xxx_player', { stream: req.query.stream, title: req.query.title });
    });

    ///////////////////////////////////////////////////////////////////
    // EROTIC MOVIES
    router.get('/erotic-grid', async (req, res) => {
        try {
            const videos = await eroticScraper.getEroticVideos('https://eroticmv.com/category/genre/classic-erotica/');
            res.render('pages/xxx/eroticVideos', { videos, tag: 'Erotic Movies' });
        } catch (err) {
            console.error('[Erotic Route] Error:', err);
            res.status(500).send('Failed to load erotic movies.');
        }
    });

    ///////////////////////////////////////////////////////////////////
    // SECOND LIFE DESTINATIONS
    router.get('/sl-destinations', async (req, res) => {
    // Definimos os valores padrão aqui:
    // Se 'tag' não vier na query, usa 'Editor Picks'
    // Se 'url' não vier na query, usa a URL oficial dos Editor Picks
    const tag = req.query.tag || "Art";
    const url = req.query.url || "https://secondlife.com/destinations/art/galleries";

    try {
        // Executamos o scraper com os valores (sejam os vindos da query ou os padrão)
        const [destinations, favorites] = await Promise.all([
            slScraper.getDestinations({ url, tag }),
            slScraper.getFavorites() // Removi o Promise.resolve desnecessário
        ]);

        res.render('pages/secondlife/sl_grid', { destinations, tag, favorites });
    } catch (err) {
        console.error('[SL Route] Error:', err);
        res.status(500).send('Failed to load destinations.');
    }
});


// Rota para buscar o teleport apenas "on-demand"
router.get('/api/sl/teleport', async (req, res) => {
    // Usamos 'detailLink' para bater com o que o EJS envia
    const { detailLink } = req.query; 

    if (!detailLink) {
        return res.status(400).json({ error: "URL em falta" });
    }

    try {
        // O nome correto da função exportada no seu slScraper.js
        const teleportLink = await slScraper.getTeleportOnDemand(detailLink);
        
        // Retornamos 'teleportUrl' para o fetch do EJS receber corretamente
        res.json({ teleportUrl: teleportLink }); 
    } catch (err) {
        console.error('[Teleport Error]:', err);
        res.status(500).json({ error: "Não foi possível obter o teleport" });
    }
});
    ///////////////////////////////////////////////////////////////////
    // PLAYER
    router.get('/tvytube', (req, res) => {
        const videoId    = req.query.videoId   || '';
        const scrollPos  = req.query.scrollPos || 0;
        const origin     = req.query.origin    || 'youtube';
        const targetID   = req.query.targetID  || req.query.tag || videoId;
        const targetMode = req.query.targetMode || 'user';
        const menu       = req.query.menu      || '';
        const title       = req.query.title      || 'No Title';

        console.log(`[Player Sync] Mode: ${origin} | ID: ${videoId} | Context: ${targetID}`);

        res.render('pages/tvytube', { videoId, targetID, targetMode, scrollPos, origin, menu, title });
    });

    return router;
};
/////////////////////////////////////////////////////////////////////
/*
router.get('/eporner-grid', async (req, res) => {
    const tag = req.query.tag || 'popular';
    const EP_CATEGORIES = ['Amateur', 'Anal', 'Babe', 'BBW', 'Big Tits', 'Blowjob', 'Cumshot', 'Ebony', 'Hardcore', 'Lesbian', 'MILF', 'Pornstar', 'Solo'];

    // Criar um Controller para abortar a requisição se demorar muito
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000); // 8 segundos de limite

    try {
        const apiUrl = `https://www.eporner.com/api/v2/video/search/?query=${encodeURIComponent(tag)}&per_page=40&thumbsize=big`;
        
        console.log(`[EPORNER API] Requesting: ${apiUrl}`);

        const response = await fetch(apiUrl, {
            signal: controller.signal,
            headers: { 
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/110.0.0.0 Safari/537.36' 
            }
        });

        clearTimeout(timeout); // Limpa o timeout se responder a tempo

        if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);
        
        const data = await response.json();
        
        if (!data || !data.videos) {
            console.log("[EPORNER API] No videos found");
            return res.render('eporner-grid-template', { videos: [], tag, EP_CATEGORIES });
        }

        const videos = data.videos.map(v => ({
            videoId: v.id,
            title: v.title,
            thumbnail: v.default_thumb.src
        }));

        res.render('pages/xxx/eporner', { videos, tag, EP_CATEGORIES });

    } catch (err) {
        clearTimeout(timeout);
        console.error('[EPORNER ERROR]:', err.name === 'AbortError' ? 'Request Timeout' : err.message);
        
        // Renderiza vazio em caso de erro para não travar a interface do usuário
        res.render('pages/xxx/eporner', { 
            videos: [], 
            tag: tag, 
            EP_CATEGORIES: EP_CATEGORIES 
        });
    }
});
router.get('/eporner-player', (req, res) => {
    const videoId = req.query.id;
    const title = req.query.title || 'EPorner Video';

    if (!videoId) {
        return res.redirect('/eporner-grid');
    }

    // Construímos a URL de embed oficial
    const embedUrl = `https://www.eporner.com/embed/${videoId}/`;

    res.render('pages/xxx/eporner-player', { 
        embedUrl, 
        title 
    });
});*/
//////////////////////////////////////////////////////////////////

///////////////////////////////////////////////////////////////////
router.get('/get-sb-stream', async (req, res) => {
    const videoUrl = req.query.url; // Ex: https://spankbang.com/5p5p5/video/...

    if (!videoUrl) return res.status(400).json({ error: "URL is required" });

    try {
        const fullUrl = videoUrl.startsWith('http') ? videoUrl : `https://spankbang.com${videoUrl}`;
        
        console.log(`[SCRAPER] Extraindo de: ${fullUrl}`);

        const { data } = await axios.get(fullUrl, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Cookie': 'sb_country=US;' // Ajuda a evitar alguns bloqueios regionais
            }
        });

        const $ = cheerio.load(data);
        
        // O SpankBang guarda as qualidades de vídeo em tags <source> dentro do elemento <video>
        // ou em variáveis dentro de um script. Vamos buscar o de melhor qualidade (720p ou 1080p).
        let streamUrl = '';

        // Tentativa 1: Buscar no elemento <video>
        $('video source').each((i, el) => {
            const src = $(el).attr('src');
            if (src && src.includes('mp4')) {
                streamUrl = src;
            }
        });

        // Tentativa 2: Fallback para Regex se o HTML estiver mascarado
        if (!streamUrl) {
            const regex = /stream_url_720p\s*=\s*['"](.*?)['"]/;
            const match = data.match(regex);
            if (match && match[1]) streamUrl = match[1];
        }

        if (streamUrl) {
            console.log("[SCRAPER] Sucesso! Stream encontrado.");
            res.json({ streamUrl: streamUrl });
        } else {
            throw new Error("Não foi possível localizar o arquivo MP4");
        }

    } catch (err) {
        console.error('[SCRAPER ERROR]:', err.message);
        res.status(500).json({ error: "Falha ao extrair o vídeo. O site pode ter mudado a estrutura." });
    }
});
router.get('/spankbang-grid', async (req, res) => {
    const currentTag = req.query.tag || 'trending';
    
    // IMPORTANTE: Se a linha de baixo estiver comentada, 
    // você precisa definir a variável videos antes do res.render
    let videos = []; 
    
    // Quando você criar a função de busca, descomente aqui:
     videos = await getSpankBangVideos(currentTag); 

    res.render('pages/xxx/spankbang-grid', {
        videos: videos, // Agora a variável existe!
        tag: currentTag,
        SP_CATEGORIES: ['Trending', 'New', 'Popular', 'Amateur', 'Anal', 'MILF']
    });
});
async function getSpankBangVideos(tag) {
    try {
        // Formata a URL de busca do SpankBang
        const url = `https://spankbang.com/s/${tag.replace(/\s+/g, '+')}/?o=all`;
        
const { data } = await axios.get(url, {
    headers: { 
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Cache-Control': 'no-cache',
        'Pragma': 'no-cache',
        'Referer': 'https://spankbang.com/',
        'Sec-Ch-Ua': '"Chromium";v="124", "Google Chrome";v="124", "Not-A.Brand";v="99"',
        'Sec-Ch-Ua-Mobile': '?0',
        'Sec-Ch-Ua-Platform': '"Windows"',
    }
});

        const $ = cheerio.load(data);
        const videos = [];

        // Varre os itens da grade de vídeos do site
        $('.video-list .video-item').each((i, el) => {
            const $el = $(el);
            
            // Extrai as informações básicas de cada card
            const title = $el.find('a.n').text().trim();
            const pageUrl = $el.find('a.n').attr('href'); // Ex: /12345/video/...
            const thumbnail = $el.find('img').attr('data-src') || $el.find('img').attr('src');
            
            if (title && pageUrl) {
                videos.push({
                    title: title,
                    pageUrl: pageUrl,
                    thumbnail: thumbnail
                });
            }
        });

        return videos;
    } catch (error) {
        console.error("Erro no Scraping do SpankBang:", error.message);
        return []; // Retorna lista vazia em caso de erro
    }
}
///////////////////////////////////////////////////////////////////
// Helper: upsert TV in SQLite
function _upsertTv(db, { object_id, status, serial, url, owner, land_name, land_id, ip }) {
    try {
        db.prepare(`
            INSERT INTO tv_registry (object_id, status, serial, url, owner, land, room, ip, last_seen)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(object_id) DO UPDATE SET
                status    = excluded.status,
                serial    = excluded.serial,
                url       = excluded.url,
                owner     = excluded.owner,
                land      = excluded.land,
                room      = excluded.room,
                ip        = excluded.ip,
                last_seen = CURRENT_TIMESTAMP
        `).run(object_id, status, serial, url, owner, land_name, `room_${land_id}`, ip);
        console.log(`[Registry] TV ${object_id} synced`);
    } catch (err) {
        console.error("[Registry] DB Error:", err.message);
    }
}
/////////////////////////////////////////////////
// In your Express server (e.g. server.js)
const tvSessionStates = new Map();

router.get('/api/tv-settings-session', (req, res) => {
    const key = req.query.tvId || req.sessionID;
    const state = tvSessionStates.get(key) || null;
    res.json({ state });
});

router.post('/api/tv-settings-session', express.json(), (req, res) => {
    const key = req.body?.tvId || req.sessionID;
    const state = req.body?.state;
    if (!state || typeof state !== 'object') {
        return res.status(400).json({ error: 'Invalid state payload' });
    }
    tvSessionStates.set(key, state);

    // Optional: broadcast to other connected dashboards for the same TV
    if (req.body?.tvId && typeof io !== 'undefined') {
        io.to(req.body.tvId).emit('tv:settings-session', { tvId: req.body.tvId, state });
    }
    res.json({ ok: true });
});