export async function onRequest(context) {
    const { request, env } = context;
    const url = new URL(request.url);
    const path = url.pathname.replace('/api/', '');
    const method = request.method;

    const headers = {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, X-Dictator-Auth',
    };

    if (method === 'OPTIONS') return new Response(null, { headers });

    const getData = async (key) => {
        const data = await env.CITIZEN_KV.get(key);
        return data ? JSON.parse(data) : null;
    };
    const setData = async (key, data) => {
        await env.CITIZEN_KV.put(key, JSON.stringify(data));
    };

    // Les comptes Dictateurs (Nom: Mot de passe)
    const DICTATEURS = {
        'cedric': 'cedric2026',
        'léonie': 'leonie2026',
        'leonie': 'leonie2026'
    };

    try {
        if (path === 'config' && method === 'GET') {
            return new Response(JSON.stringify(await getData('siteConfig') || {}), { headers });
        }

        if (path === 'login' && method === 'POST') {
            const body = await request.json();
            const username = body.username.trim();
            const lowerUser = username.toLowerCase();
            const password = body.password;

            // 1. On vérifie si c'est un dictateur
            if (DICTATEURS[lowerUser] && DICTATEURS[lowerUser] === password) {
                return new Response(JSON.stringify({ success: true, role: 'dictator', name: username }), { headers });
            }

            // 2. Sinon on vérifie si c'est un citoyen
            const citizens = await getData('citizens') || {};
            const citizen = citizens[lowerUser];

            if (citizen && citizen.password === password) {
                return new Response(JSON.stringify({ success: true, role: 'citizen', citizen }), { headers });
            }

            return new Response(JSON.stringify({ success: false, message: 'Identifiants incorrects' }), { headers });
        }

        if (path === 'updateProfile' && method === 'POST') {
            const body = await request.json();
            const citizens = await getData('citizens') || {};
            const key = body.username.toLowerCase();
            
            if (citizens[key]) {
                citizens[key].flouzVisible = body.flouzVisible;
                citizens[key].casierVisible = body.casierVisible;
                if (body.newPassword) citizens[key].password = body.newPassword;
                await setData('citizens', citizens);
                return new Response(JSON.stringify({ success: true }), { headers });
            }
            return new Response(JSON.stringify({ success: false }), { headers });
        }

        // --- ROUTES ADMIN ---
        const authHeader = request.headers.get('X-Dictator-Auth');
        let isDictatorAuth = false;
        if (authHeader) {
            const lowerAuth = authHeader.toLowerCase();
            if (DICTATEURS[lowerAuth]) isDictatorAuth = true;
        }
        
        if (path.startsWith('admin/') && !isDictatorAuth) {
            return new Response(JSON.stringify({ message: 'Accès refusé' }), { status: 403, headers });
        }

        if (path === 'admin/getAll' && method === 'GET') {
            const citizens = await getData('citizens') || {};
            const config = await getData('siteConfig') || {};
            return new Response(JSON.stringify({ citizens, config }), { headers });
        }

        if (path === 'admin/createCitizen' && method === 'POST') {
            const body = await request.json();
            const citizens = await getData('citizens') || {};
            const key = body.username.toLowerCase();

            if (citizens[key] || DICTATEURS[key]) {
                return new Response(JSON.stringify({ success: false, message: 'Ce nom est déjà pris' }), { headers });
            }

            citizens[key] = {
                username: body.username,
                password: '1234',
                flouz: 100000,
                flouzVisible: true,
                casierVisible: true,
                status: 'Citoyen',
                casier: []
            };
            await setData('citizens', citizens);
            return new Response(JSON.stringify({ success: true }), { headers });
        }

        if (path === 'admin/applySentence' && method === 'POST') {
            const body = await request.json();
            const citizens = await getData('citizens') || {};
            const key = body.username.toLowerCase();

            if (citizens[key]) {
                citizens[key].casier.push({
                    article: body.article,
                    peine: body.peine,
                    date: new Date().toISOString()
                });
                if (body.peine.toLowerCase().includes('bannissement')) citizens[key].status = 'Banni';
                await setData('citizens', citizens);
                return new Response(JSON.stringify({ success: true }), { headers });
            }
            return new Response(JSON.stringify({ success: false }), { headers });
        }

        if (path === 'admin/updateConfig' && method === 'POST') {
            const body = await request.json();
            await setData('siteConfig', body);
            return new Response(JSON.stringify({ success: true }), { headers });
        }

        return new Response(JSON.stringify({ message: 'Route introuvable' }), { status: 404, headers });
    } catch (e) {
        return new Response(JSON.stringify({ error: e.message }), { status: 500, headers });
    }
}
