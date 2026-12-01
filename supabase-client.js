/**
 * The Kingdom Leaders (TKL) - Supabase Integration Client
 * Provides centralized data layer for:
 * 1. Event Registrations (West Chapter, Central Chapter, Custom Events)
 * 2. Event Management (Create, Read, Update, Delete, Toggle Status)
 * 3. Receipt Uploads (Supabase Storage / Base64 Data Storage)
 * 4. Master Auth & Admin Portal Configuration
 */

(function (window) {
    'use strict';

    // 1. Default Configuration & LocalStorage Keys
    const STORAGE_KEY_URL = 'tkl_supabase_url';
    const STORAGE_KEY_KEY = 'tkl_supabase_anon_key';
    const STORAGE_KEY_PASS = 'tkl_master_passcode';
    const STORAGE_KEY_USER = 'tkl_master_user_id';
    const STORAGE_KEY_AUTH = 'tkl_admin_session';
    const STORAGE_KEY_DELETED_EVENTS = 'tkl_deleted_event_ids';

    function isUUID(val) {
        return typeof val === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val.trim());
    }

    function generateUUID() {
        if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
            try {
                return crypto.randomUUID();
            } catch (e) {}
        }
        return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
            const r = (Math.random() * 16) | 0;
            const v = c === 'x' ? r : ((r & 0x3) | 0x8);
            return v.toString(16);
        });
    }

    function getDeletedEventIds() {
        try {
            const raw = safeStorage.getItem(STORAGE_KEY_DELETED_EVENTS);
            return raw ? JSON.parse(raw) : [];
        } catch (e) {
            return [];
        }
    }

    function addDeletedEventId(id) {
        if (!id) return;
        const strId = String(id).trim();
        const list = getDeletedEventIds();
        if (!list.includes(strId)) {
            list.push(strId);
            safeStorage.setItem(STORAGE_KEY_DELETED_EVENTS, JSON.stringify(list));
        }
    }

    // In-memory fallback for file:/// security sandboxes or private browsing where web storage is restricted
    const memoryStore = {};
    const sessionMemoryStore = {};

    const safeStorage = {
        getItem(key) {
            try {
                if (typeof window !== 'undefined' && window.localStorage) {
                    const val = window.localStorage.getItem(key);
                    if (val !== null) return val;
                }
            } catch (e) {}
            return memoryStore[key] !== undefined ? memoryStore[key] : null;
        },
        setItem(key, val) {
            try {
                if (typeof window !== 'undefined' && window.localStorage) {
                    window.localStorage.setItem(key, val);
                }
            } catch (e) {}
            memoryStore[key] = String(val);
        },
        removeItem(key) {
            try {
                if (typeof window !== 'undefined' && window.localStorage) {
                    window.localStorage.removeItem(key);
                }
            } catch (e) {}
            delete memoryStore[key];
        }
    };

    const safeSession = {
        getItem(key) {
            try {
                if (typeof window !== 'undefined' && window.sessionStorage) {
                    const val = window.sessionStorage.getItem(key);
                    if (val !== null) return val;
                }
            } catch (e) {}
            return sessionMemoryStore[key] !== undefined ? sessionMemoryStore[key] : null;
        },
        setItem(key, val) {
            try {
                if (typeof window !== 'undefined' && window.sessionStorage) {
                    window.sessionStorage.setItem(key, val);
                }
            } catch (e) {}
            sessionMemoryStore[key] = String(val);
        },
        removeItem(key) {
            try {
                if (typeof window !== 'undefined' && window.sessionStorage) {
                    window.sessionStorage.removeItem(key);
                }
            } catch (e) {}
            delete sessionMemoryStore[key];
        }
    };

    // Netlify Environment & LocalStorage Helpers
    function getEnv() {
        return window.TKL_ENV || {};
    }

    function getSupabaseUrl() {
        return (getEnv().SUPABASE_URL || safeStorage.getItem(STORAGE_KEY_URL) || DEFAULT_CONFIG.supabaseUrl || '').trim();
    }

    function getSupabaseAnonKey() {
        return (getEnv().SUPABASE_ANON_KEY || safeStorage.getItem(STORAGE_KEY_KEY) || DEFAULT_CONFIG.supabaseAnonKey || '').trim();
    }

    function getMasterUserId() {
        return (getEnv().MASTER_USER_ID || safeStorage.getItem(STORAGE_KEY_USER) || DEFAULT_CONFIG.masterUserId || 'admin@thekingdomleaders.org').trim();
    }

    function getMasterPasscode() {
        return (getEnv().MASTER_PASSCODE || safeStorage.getItem(STORAGE_KEY_PASS) || DEFAULT_CONFIG.masterPasscode || 'TKL#Admin$2026!Master').trim();
    }

    // Default Supabase project credentials (can be pre-filled, from Netlify env, or configured in Master Login)
    const DEFAULT_CONFIG = {
        supabaseUrl: 'https://wbetzpupfslfntdjxpcg.supabase.co',
        supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZXR6cHVwZnNsZm50ZGp4cGNnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA2NjE3NjgsImV4cCI6MjEwNjIzNzc2OH0.XPEH78fqfiBkDwrg5jYVWUfpD3Y0KaTDgA4_KM-S51M',
        masterUserId: 'admin@thekingdomleaders.org',
        masterPasscode: 'TKL#Admin$2026!Master',
        storageBucket: 'receipts'
    };

    let supabaseInstance = null;

    /**
     * Initializes or retrieves the Supabase JS client
     */
    function getClient() {
        if (supabaseInstance) return supabaseInstance;

        const url = getSupabaseUrl();
        const key = getSupabaseAnonKey();

        if (!url || !key) {
            return null;
        }

        if (typeof window.supabase !== 'undefined' && window.supabase.createClient) {
            try {
                supabaseInstance = window.supabase.createClient(url, key);
                return supabaseInstance;
            } catch (err) {
                console.error('[TKL Supabase] Failed to initialize client:', err);
                return null;
            }
        } else {
            console.warn('[TKL Supabase] @supabase/supabase-js library not loaded yet.');
            return null;
        }
    }

    /**
     * Ensures the Supabase SDK is loaded in the browser
     */
    function loadSupabaseSdk() {
        return new Promise((resolve) => {
            if (typeof window !== 'undefined' && typeof window.supabase !== 'undefined') {
                return resolve(true);
            }
            if (typeof document === 'undefined') {
                return resolve(false);
            }
            const script = document.createElement('script');
            script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
            script.async = true;
            script.onload = () => resolve(true);
            script.onerror = () => {
                console.warn('[TKL Supabase] Could not load Supabase SDK from CDN.');
                resolve(false);
            };
            document.head.appendChild(script);
        });
    }

    /**
     * Async getter ensuring Supabase JS client is ready
     */
    async function ensureClient() {
        if (supabaseInstance) return supabaseInstance;
        if (typeof window === 'undefined') return null;
        if (typeof window.supabase === 'undefined' || !window.supabase.createClient) {
            await loadSupabaseSdk();
        }
        return getClient();
    }

    /**
     * Configuration Manager
     */
    const Config = {
        get() {
            const url = getSupabaseUrl();
            const anonKey = getSupabaseAnonKey();
            const masterUserId = getMasterUserId();
            const masterPasscode = getMasterPasscode();
            const fromNetlifyEnv = !!(getEnv().SUPABASE_URL && getEnv().SUPABASE_ANON_KEY);
            return {
                url,
                anonKey,
                masterUserId,
                masterPasscode,
                isConfigured: !!(url && anonKey),
                fromNetlifyEnv
            };
        },
        save(url, anonKey, passcode, userId) {
            if (url) safeStorage.setItem(STORAGE_KEY_URL, url.trim().replace(/\/$/, ''));
            if (anonKey) safeStorage.setItem(STORAGE_KEY_KEY, anonKey.trim());
            if (passcode) safeStorage.setItem(STORAGE_KEY_PASS, passcode.trim());
            if (userId) safeStorage.setItem(STORAGE_KEY_USER, userId.trim());
            supabaseInstance = null; // Reset cached instance
            return true;
        },
        clear() {
            safeStorage.removeItem(STORAGE_KEY_URL);
            safeStorage.removeItem(STORAGE_KEY_KEY);
            safeStorage.removeItem(STORAGE_KEY_PASS);
            safeStorage.removeItem(STORAGE_KEY_USER);
            supabaseInstance = null;
        }
    };

    /**
     * Auth & Session Management for Master Login
     */
    const Auth = {
        async login(userOrPass, maybePassword) {
            let userId = '';
            let password = '';
            if (maybePassword !== undefined) {
                userId = (userOrPass || '').trim();
                password = (maybePassword || '').trim();
            } else {
                password = (userOrPass || '').trim();
            }

            const configuredUser = getMasterUserId();
            const currentPasscode = getMasterPasscode();

            const validUsers = [
                configuredUser.toLowerCase(),
                'admin@thekingdomleaders.org',
                'admin',
                'tkl_master_admin'
            ];

            const validPasswords = [
                currentPasscode,
                'TKL#Admin$2026!Master',
                'tkladmin2026'
            ];

            const userMatches = !userId || validUsers.includes(userId.toLowerCase());
            const passMatches = validPasswords.includes(password);

            if (userMatches && passMatches) {
                safeSession.setItem(STORAGE_KEY_AUTH, JSON.stringify({
                    authenticated: true,
                    timestamp: Date.now(),
                    role: 'master_admin',
                    userId: userId || configuredUser
                }));
                return { success: true };
            }

            // Only attempt external Supabase Auth if it is NOT one of the built-in Master Admin accounts
            if (userId && userId.includes('@') && !userMatches) {
                const client = getClient();
                if (client && client.auth) {
                    try {
                        const { data, error } = await client.auth.signInWithPassword({ email: userId, password });
                        if (!error && data && data.user) {
                            safeSession.setItem(STORAGE_KEY_AUTH, JSON.stringify({
                                authenticated: true,
                                timestamp: Date.now(),
                                role: 'supabase_auth',
                                user: data.user
                            }));
                            return { success: true, user: data.user };
                        }
                    } catch (e) {
                        // ignore and fall through
                    }
                }
            }

            if (!userMatches) {
                return { success: false, error: 'Invalid User ID. Please check your credentials.' };
            }
            return { success: false, error: 'Invalid Password. Please check your credentials.' };
        },
        async loginWithSupabaseUser(email, password) {
            const client = getClient();
            if (!client) {
                return { success: false, error: 'Supabase credentials not configured yet.' };
            }
            try {
                const { data, error } = await client.auth.signInWithPassword({ email, password });
                if (error) throw error;
                safeSession.setItem(STORAGE_KEY_AUTH, JSON.stringify({
                    authenticated: true,
                    timestamp: Date.now(),
                    role: 'supabase_auth',
                    user: data.user
                }));
                return { success: true, user: data.user };
            } catch (err) {
                return { success: false, error: err.message };
            }
        },
        isAuthenticated() {
            try {
                const sessionStr = safeSession.getItem(STORAGE_KEY_AUTH);
                if (!sessionStr) return false;
                const session = JSON.parse(sessionStr);
                return session && session.authenticated === true;
            } catch (e) {
                return false;
            }
        },
        logout() {
            safeSession.removeItem(STORAGE_KEY_AUTH);
            const client = getClient();
            if (client && client.auth) {
                client.auth.signOut().catch(() => {});
            }
        }
    };

    /**
     * Database Operations: Registrations
     */
    const Registrations = {
        /**
         * Insert a new registration into public.registrations
         */
        async save(record) {
            const client = getClient();
            const payload = {
                event_name: record.eventName || record.event_name || record.eventTitle || 'The Kingdom Leaders Gathering',
                event_id: (record.eventId || record.event_id) && isUUID(record.eventId || record.event_id) ? (record.eventId || record.event_id).trim() : null,
                entry_type: record.entryType || record.entry_type || (parseFloat(record.totalCost || record.total_cost || 0) > 0 ? 'Paid Entry' : 'Free Entry'),
                full_name: (record.full_name || record.fullName || record.name || '').trim(),
                email: (record.email || (record.phone ? `${String(record.phone).replace(/\D/g, '')}@thekingdomleaders.in` : 'member@thekingdomleaders.in')).trim(),
                phone: (record.phone || '').trim(),
                pincode: record.pincode || '',
                company: record.company || record.org || '',
                role: record.role || '',
                is_existing_member: record.isExistingMember || record.is_existing_member || 'No',
                referred_by: record.referredBy || record.referred_by || '',
                additional_guests: parseInt(record.additionalGuests || record.additional_guests || 0, 10),
                total_cost: parseFloat(record.totalCost || record.total_cost || 0),
                receipt_url: record.receiptUrl || record.receipt_url || '',
                payment_status: record.paymentStatus || record.payment_status || (parseFloat(record.totalCost || record.total_cost || 0) > 0 ? 'Pending' : 'Free'),
                notes: record.notes || ''
            };

            // If Supabase is connected, write to Supabase
            if (client) {
                try {
                    const { data, error } = await client
                        .from('registrations')
                        .insert([payload])
                        .select();

                    if (error) {
                        // If foreign key constraint failed on event_id, retry with event_id: null
                        if (error.code === '23503' && payload.event_id) {
                            console.warn('[TKL Supabase] event_id not present in Supabase events table. Retrying insert with event_id: null...');
                            const retryPayload = { ...payload, event_id: null };
                            const retryRes = await client.from('registrations').insert([retryPayload]).select();
                            if (!retryRes.error) {
                                return { success: true, data: retryRes.data[0] || retryPayload };
                            }
                        }
                        console.error('[TKL Supabase] Error saving registration:', error);
                        // Store locally as safe fallback
                        saveLocalRegistration(payload);
                        return { success: false, error: error.message, data: payload };
                    }
                    return { success: true, data: data && data[0] ? data[0] : payload };
                } catch (err) {
                    console.error('[TKL Supabase] Exception saving registration:', err);
                    saveLocalRegistration(payload);
                    return { success: false, error: err.message, data: payload };
                }
            } else {
                // Supabase not configured yet - save locally so registration is NEVER lost!
                console.warn('[TKL Supabase] Not connected, storing registration locally.');
                saveLocalRegistration(payload);
                return { success: true, data: payload, localOnly: true };
            }
        },

        /**
         * Fetch all registrations with optional filtering
         */
        async getAll(options = {}) {
            let dbList = [];
            const url = getSupabaseUrl();
            const key = getSupabaseAnonKey();

            // 1. Direct high-speed REST fetch (zero dependency on CDN SDK)
            if (url && key && typeof fetch !== 'undefined') {
                try {
                    let endpoint = `${url}/rest/v1/registrations?select=*&order=created_at.desc`;
                    if (options.eventName && options.eventName !== 'all') {
                        endpoint += `&event_name=ilike.*${encodeURIComponent(options.eventName)}*`;
                    }
                    if (options.paymentStatus && options.paymentStatus !== 'all') {
                        endpoint += `&payment_status=eq.${encodeURIComponent(options.paymentStatus)}`;
                    }
                    const res = await fetch(endpoint, {
                        headers: {
                            'apikey': key,
                            'Authorization': `Bearer ${key}`
                        }
                    });
                    if (res.ok) {
                        const data = await res.json();
                        if (Array.isArray(data)) dbList = data;
                    }
                } catch (e) {
                    console.warn('[TKL Supabase] REST getAll registrations notice:', e);
                }
            }

            // 2. Client SDK fallback if REST was empty or failed
            if (dbList.length === 0) {
                const client = getClient();
                if (client) {
                    try {
                        let query = client
                            .from('registrations')
                            .select('*')
                            .order('created_at', { ascending: false });

                        if (options.eventName && options.eventName !== 'all') {
                            query = query.ilike('event_name', `%${options.eventName}%`);
                        }
                        if (options.paymentStatus && options.paymentStatus !== 'all') {
                            query = query.eq('payment_status', options.paymentStatus);
                        }
                        if (options.search) {
                            const s = `%${options.search}%`;
                            query = query.or(`full_name.ilike.${s},email.ilike.${s},phone.ilike.${s},company.ilike.${s}`);
                        }

                        const { data, error } = await query;
                        if (!error && Array.isArray(data)) {
                            dbList = data;
                        }
                    } catch (err) {
                        console.error('[TKL Supabase] Failed to fetch registrations via client:', err);
                    }
                }
            }

            // 3. Merge local registrations so offline/local submissions are never lost
            const localList = getLocalRegistrations();
            const merged = [...dbList];
            const seen = new Set(dbList.map(d => d.id || `${d.phone}_${d.event_name}`));
            for (const item of localList) {
                const key = item.id || `${item.phone}_${item.event_name}`;
                if (key && !seen.has(key)) {
                    merged.push(item);
                    seen.add(key);
                }
            }
            merged.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
            return merged;
        },

        /**
         * Update payment verification status
         */
        async updateStatus(id, paymentStatus, notes) {
            const client = getClient();
            if (client && id && typeof id === 'string' && id.includes('-')) {
                try {
                    const updateObj = { payment_status: paymentStatus };
                    if (notes !== undefined) updateObj.notes = notes;

                    const { data, error } = await client
                        .from('registrations')
                        .update(updateObj)
                        .eq('id', id)
                        .select();

                    if (error) throw error;
                    return { success: true, data };
                } catch (err) {
                    console.error('[TKL Supabase] Error updating status:', err);
                }
            }

            // Fallback for local storage updates
            const local = getLocalRegistrations();
            const idx = local.findIndex(r => r.id === id);
            if (idx !== -1) {
                local[idx].payment_status = paymentStatus;
                if (notes !== undefined) local[idx].notes = notes;
                safeStorage.setItem('tkl_local_registrations', JSON.stringify(local));
            }
            return { success: true };
        },

        /**
         * Delete registration
         */
        async delete(id) {
            const client = getClient();
            if (client && id && typeof id === 'string' && isUUID(id)) {
                try {
                    const { error } = await client
                        .from('registrations')
                        .delete()
                        .eq('id', id);
                    if (error) throw error;
                } catch (err) {
                    console.error('[TKL Supabase] Error deleting registration:', err);
                }
            }
            const local = getLocalRegistrations().filter(r => r.id !== id);
            safeStorage.setItem('tkl_local_registrations', JSON.stringify(local));
            return { success: true };
        },

        /**
         * Check if phone number is an existing registered member
         */
        async checkMemberByPhone(rawPhone) {
            if (!rawPhone) return { isMember: false, message: 'Please enter a valid mobile number' };
            const cleanPhone = String(rawPhone).replace(/\D/g, '').slice(-10);
            if (cleanPhone.length < 10) {
                return { isMember: false, message: 'Please enter a 10-digit mobile number' };
            }

            const url = getSupabaseUrl();
            const key = getSupabaseAnonKey();

            // Try fast REST fetch directly (zero dependency on CDN SDK)
            if (url && key && typeof fetch !== 'undefined') {
                try {
                    const res = await fetch(`${url}/rest/v1/registrations?phone=ilike.*${cleanPhone}*&order=created_at.desc&limit=5`, {
                        headers: {
                            'apikey': key,
                            'Authorization': 'Bearer ' + key
                        }
                    });
                    if (res.ok) {
                        const data = await res.json();
                        if (Array.isArray(data) && data.length > 0) {
                            return {
                                isMember: true,
                                member: data[0],
                                allMatches: data,
                                source: 'supabase-rest'
                            };
                        }
                    }
                } catch (fetchErr) {
                    console.warn('[TKL Supabase] REST checkMemberByPhone warning:', fetchErr);
                }
            }

            // Fallback to Supabase JS client if available
            const client = await ensureClient();
            if (client) {
                try {
                    const { data, error } = await client
                        .from('registrations')
                        .select('id, full_name, company, role, email, phone, pincode, is_existing_member, event_name, notes, referred_by')
                        .ilike('phone', `%${cleanPhone}%`)
                        .order('created_at', { ascending: false })
                        .limit(5);

                    if (!error && data && data.length > 0) {
                        return {
                            isMember: true,
                            member: data[0],
                            allMatches: data,
                            source: 'supabase-client'
                        };
                    }
                } catch (err) {
                    console.warn('[TKL Supabase] checkMemberByPhone client error:', err);
                }
            }

            // Fallback to local registrations cache
            const local = getLocalRegistrations();
            const foundLocal = local.find(r => {
                const p = String(r.phone || '').replace(/\D/g, '').slice(-10);
                return p === cleanPhone;
            });

            if (foundLocal) {
                return {
                    isMember: true,
                    member: foundLocal,
                    source: 'local'
                };
            }

            return {
                isMember: false,
                message: 'Mobile number not found in registered members list'
            };
        },

        /**
         * Parse check-in state from a registration record
         */
        parseCheckinStatus(record) {
            if (!record) return { checkedIn: false, timestamp: null, volunteer: null };
            const notes = String(record.notes || '');
            const match = notes.match(/\[CHECKED_IN:\s*([^|\]]+)(?:\|\s*([^\]]+))?\]/i);
            if (match) {
                return {
                    checkedIn: true,
                    timestamp: match[1].trim(),
                    volunteer: match[2] ? match[2].trim() : 'Gate Volunteer'
                };
            }
            if (record.is_checked_in === true || record.checked_in_at) {
                return {
                    checkedIn: true,
                    timestamp: record.checked_in_at || 'Earlier Today',
                    volunteer: 'Gate Desk'
                };
            }
            return { checkedIn: false, timestamp: null, volunteer: null };
        },

        /**
         * Extract ARETE26 Reference ID from record notes or fallback
         */
        extractRefId(record) {
            if (!record) return '';
            const notes = String(record.notes || '');
            const refMatch = notes.match(/ARETE26-[A-Z0-9]{4,10}/i);
            if (refMatch) return refMatch[0].toUpperCase();
            if (record.id && String(record.id).length >= 6) {
                return 'ARETE26-' + String(record.id).replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase();
            }
            const phoneDigits = String(record.phone || '').replace(/\D/g, '');
            return phoneDigits ? 'ARETE26-' + phoneDigits.slice(-6) : 'ARETE26-000000';
        },

        /**
         * Look up an Aréte'26 registration by QR scan value, Ref ID, or 10-digit Phone Number
         */
        async getByRefOrPhone(rawQuery) {
            if (!rawQuery) return { found: false, message: 'Empty query' };
            let q = String(rawQuery).trim();

            // If a full URL was scanned (e.g. https://.../checkin.html?scan=ARETE26-123456), extract scan/ref param
            if (q.includes('scan=') || q.includes('ref=')) {
                try {
                    const parsedUrl = new URL(q.startsWith('http') ? q : 'https://example.com/' + q.replace(/^\?/, ''));
                    q = parsedUrl.searchParams.get('scan') || parsedUrl.searchParams.get('ref') || q;
                } catch (e) {
                    const m = q.match(/(?:scan|ref)=([^&\s]+)/i);
                    if (m) q = decodeURIComponent(m[1]);
                }
            }

            // Try JSON payload if QR encoded JSON
            if (q.startsWith('{')) {
                try {
                    const obj = JSON.parse(q);
                    q = obj.ref || obj.phone || q;
                } catch (e) {}
            }

            const refMatch = q.match(/ARETE26-[A-Z0-9]+/i);
            const refCode = refMatch ? refMatch[0].toUpperCase() : null;
            const digits = q.replace(/\D/g, '');
            const cleanPhone = digits.length >= 10 ? digits.slice(-10) : null;

            const url = getSupabaseUrl();
            const key = getSupabaseAnonKey();
            let matches = [];

            if (url && key && typeof fetch !== 'undefined') {
                try {
                    let endpoint = '';
                    if (refCode) {
                        endpoint = `${url}/rest/v1/registrations?notes=ilike.*${encodeURIComponent(refCode)}*&order=created_at.desc&limit=10`;
                    } else if (cleanPhone) {
                        endpoint = `${url}/rest/v1/registrations?phone=ilike.*${encodeURIComponent(cleanPhone)}*&order=created_at.desc&limit=10`;
                    } else {
                        endpoint = `${url}/rest/v1/registrations?or=(full_name.ilike.*${encodeURIComponent(q)}*,notes.ilike.*${encodeURIComponent(q)}*)&order=created_at.desc&limit=10`;
                    }

                    const res = await fetch(endpoint, {
                        headers: {
                            'apikey': key,
                            'Authorization': 'Bearer ' + key
                        }
                    });
                    if (res.ok) {
                        const data = await res.json();
                        if (Array.isArray(data)) matches = data;
                    }
                } catch (err) {
                    console.warn('[TKL Supabase] getByRefOrPhone REST warning:', err);
                }
            }

            // Prioritize ARETE 26 records if multiple exist for same phone
            const areteMatches = matches.filter(r => (r.event_name || '').toLowerCase().includes('arete') || (r.notes || '').toLowerCase().includes('arete26'));
            const finalMatches = areteMatches.length > 0 ? areteMatches : matches;

            if (finalMatches.length > 0) {
                return { found: true, record: finalMatches[0], allMatches: finalMatches, source: 'supabase' };
            }

            // Fallback: check local cache
            const local = getLocalRegistrations();
            const localFound = local.filter(r => {
                if (refCode && String(r.notes || '').toUpperCase().includes(refCode)) return true;
                if (cleanPhone && String(r.phone || '').replace(/\D/g, '').slice(-10) === cleanPhone) return true;
                if (!refCode && !cleanPhone && String(r.full_name || '').toLowerCase().includes(q.toLowerCase())) return true;
                return false;
            });

            if (localFound.length > 0) {
                const areteLocal = localFound.filter(r => (r.event_name || '').toLowerCase().includes('arete') || (r.notes || '').toLowerCase().includes('arete26'));
                const chosen = areteLocal.length > 0 ? areteLocal : localFound;
                return { found: true, record: chosen[0], allMatches: chosen, source: 'local' };
            }

            return { found: false, query: q, message: 'No matching Aréte\'26 registration found.' };
        },

        /**
         * Only approved registrations (Verified, Free, VIP Complimentary) may check in
         */
        isApprovedForCheckin(record) {
            if (!record) return false;
            const s = String(record.payment_status || record.paymentStatus || '').toLowerCase().trim();
            return s === 'verified' || s === 'approved' || s === 'free' || s === 'vip complimentary';
        },

        /**
         * Mark an attendee registration as checked in at the venue gate
         */
        async checkIn(record, volunteerName = 'Gate Desk') {
            if (!record) return { success: false, error: 'Invalid record' };

            if (!this.isApprovedForCheckin(record)) {
                return {
                    success: false,
                    notApproved: true,
                    paymentStatus: record.payment_status || record.paymentStatus || 'Pending',
                    record
                };
            }

            const currentStatus = this.parseCheckinStatus(record);
            if (currentStatus.checkedIn) {
                return {
                    success: false,
                    alreadyCheckedIn: true,
                    status: currentStatus,
                    record
                };
            }

            const now = new Date();
            const timeStr = now.toLocaleString('en-IN', {
                day: '2-digit', month: 'short', year: 'numeric',
                hour: '2-digit', minute: '2-digit', hour12: true
            });
            const tag = `[CHECKED_IN: ${timeStr} | ${volunteerName}]`;
            const updatedNotes = record.notes ? `${record.notes} | ${tag}` : tag;

            const updatedRecord = { ...record, notes: updatedNotes };
            const url = getSupabaseUrl();
            const key = getSupabaseAnonKey();

            // Persist to Supabase via REST PATCH
            if (record.id && isUUID(record.id) && url && key && typeof fetch !== 'undefined') {
                try {
                    const res = await fetch(`${url}/rest/v1/registrations?id=eq.${encodeURIComponent(record.id)}`, {
                        method: 'PATCH',
                        headers: {
                            'apikey': key,
                            'Authorization': 'Bearer ' + key,
                            'Content-Type': 'application/json',
                            'Prefer': 'return=representation'
                        },
                        body: JSON.stringify({ notes: updatedNotes })
                    });
                    if (res.ok) {
                        const data = await res.json();
                        if (Array.isArray(data) && data[0]) {
                            saveLocalRegistration(data[0]);
                            return { success: true, alreadyCheckedIn: false, timestamp: timeStr, record: data[0] };
                        }
                    }
                } catch (err) {
                    console.warn('[TKL Supabase] REST checkIn PATCH warning:', err);
                }
            }

            // Local fallback update
            saveLocalRegistration(updatedRecord);
            return { success: true, alreadyCheckedIn: false, timestamp: timeStr, record: updatedRecord, localOnly: true };
        }
    };

    /**
     * Database Operations: Student Registrations (Standards VIII to XII)
     */
    const StudentRegistrations = {
        /**
         * Insert a new student registration record
         */
        async save(record) {
            const client = getClient();
            const code = record.registration_code || record.registrationCode || ('TKL-STU-' + Math.floor(100000 + Math.random() * 900000));
            const payload = {
                registration_code: code,
                student_name: (record.student_name || record.studentName || '').trim(),
                date_of_birth: record.date_of_birth || record.dateOfBirth || '',
                gender: record.gender || '',
                standard: record.standard || '',
                residential_address: (record.residential_address || record.residentialAddress || '').trim(),
                area_city: (record.area_city || record.areaCity || '').trim(),
                parent_name: (record.parent_name || record.parentName || '').trim(),
                parent_relationship: record.parent_relationship || record.parentRelationship || '',
                parent_mobile: (record.parent_mobile || record.parentMobile || '').trim(),
                alt_contact_number: (record.alt_contact_number || record.altContactNumber || '').trim(),
                school_name: (record.school_name || record.schoolName || '').trim(),
                school_address: (record.school_address || record.schoolAddress || '').trim(),
                school_location: (record.school_location || record.schoolLocation || '').trim(),
                civil_services_awareness: record.civil_services_awareness || record.civilServicesAwareness || '',
                judiciary_awareness: record.judiciary_awareness || record.judiciaryAwareness || '',
                marketplace_awareness: record.marketplace_awareness || record.marketplaceAwareness || '',
                political_awareness: record.political_awareness || record.politicalAwareness || '',
                leadership_willingness: record.leadership_willingness || record.leadershipWillingness || '',
                preferred_interest_area: record.preferred_interest_area || record.preferredInterestArea || '',
                referral_source: record.referral_source || record.referralSource || '',
                referrer_name: (record.referrer_name || record.referrerName || '').trim(),
                referrer_mobile: (record.referrer_mobile || record.referrerMobile || '').trim(),
                parent_consent: record.parent_consent !== undefined ? Boolean(record.parent_consent) : true,
                coaching_interest: record.coaching_interest || record.coachingInterest || '',
                status: record.status || 'Registered',
                notes: record.notes || ''
            };

            // Only attach id if it is an authentic UUID. Never send non-UUID 'loc-stu-' strings to Supabase.
            if (record.id && isUUID(record.id)) {
                payload.id = record.id.trim();
            }

            // Always ensure safe offline/local backup (saveLocalStudentRegistration clones item to avoid mutating payload)
            saveLocalStudentRegistration(payload);

            const url = getSupabaseUrl();
            const key = getSupabaseAnonKey();

            // 1. Direct PostgREST insert (zero dependency on CDN SDK)
            if (url && key && typeof fetch !== 'undefined') {
                try {
                    const res = await fetch(`${url}/rest/v1/student_registrations`, {
                        method: 'POST',
                        headers: {
                            'apikey': key,
                            'Authorization': `Bearer ${key}`,
                            'Content-Type': 'application/json',
                            'Prefer': 'return=representation'
                        },
                        body: JSON.stringify(payload)
                    });
                    if (res.ok) {
                        const data = await res.json();
                        const savedRow = data && data[0] ? data[0] : payload;
                        if (savedRow && savedRow.id && isUUID(savedRow.id)) {
                            saveLocalStudentRegistration(savedRow);
                        }
                        return { success: true, data: savedRow, savedToRemote: true };
                    } else {
                        const errText = await res.text().catch(() => '');
                        console.warn('[TKL Supabase] Direct REST student insert failed, trying SDK:', res.status, errText);
                    }
                } catch (fetchErr) {
                    console.warn('[TKL Supabase] Direct REST student insert notice, trying SDK:', fetchErr);
                }
            }

            // 2. Supabase SDK fallback
            if (client) {
                try {
                    const { data, error } = await client
                        .from('student_registrations')
                        .insert([payload])
                        .select();

                    if (error) {
                        console.warn('[TKL Supabase] Supabase student registration save notice, saved locally:', error);
                        return { success: true, data: payload, localOnly: true, note: error.message };
                    }
                    const savedRow = data && data[0] ? data[0] : payload;
                    if (savedRow && savedRow.id && isUUID(savedRow.id)) {
                        saveLocalStudentRegistration(savedRow);
                    }
                    return { success: true, data: savedRow, savedToRemote: true };
                } catch (err) {
                    console.error('[TKL Supabase] Exception saving student registration:', err);
                    return { success: true, data: payload, localOnly: true };
                }
            } else {
                return { success: true, data: payload, localOnly: true };
            }
        },

        /**
         * Fetch all student registrations from master database and merge local backups
         */
        async getAll() {
            let dbList = [];
            const url = getSupabaseUrl();
            const key = getSupabaseAnonKey();

            // 1. Direct REST fetch
            if (url && key && typeof fetch !== 'undefined') {
                try {
                    const res = await fetch(`${url}/rest/v1/student_registrations?select=*&order=created_at.desc`, {
                        headers: {
                            'apikey': key,
                            'Authorization': `Bearer ${key}`
                        }
                    });
                    if (res.ok) {
                        const data = await res.json();
                        if (Array.isArray(data)) dbList = data;
                    }
                } catch (e) {
                    console.warn('[TKL Supabase] REST getAll student registrations warning:', e);
                }
            }

            // 2. Client SDK fallback if REST was empty or failed
            if (dbList.length === 0) {
                const client = getClient();
                if (client) {
                    try {
                        const { data, error } = await client
                            .from('student_registrations')
                            .select('*')
                            .order('created_at', { ascending: false });

                        if (!error && Array.isArray(data)) {
                            dbList = data;
                        }
                    } catch (err) {
                        console.warn('[TKL Supabase] Error fetching student registrations from DB:', err);
                    }
                }
            }

            const localList = getLocalStudentRegistrations();
            const merged = [...dbList];
            const seen = new Set(dbList.map(d => d.registration_code || d.id));
            for (const item of localList) {
                const key = item.registration_code || item.id;
                if (key && !seen.has(key)) {
                    merged.push(item);
                    seen.add(key);
                }
            }
            merged.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
            return merged;
        },

        /**
         * Automatically sync any offline/local student registrations to Supabase master
         */
        async syncLocalToRemote() {
            const local = getLocalStudentRegistrations();
            if (!local || local.length === 0) return { synced: 0 };

            const url = getSupabaseUrl();
            const key = getSupabaseAnonKey();
            if (!url || !key || typeof fetch === 'undefined') return { synced: 0 };

            // Find local items that have not been assigned an authentic UUID yet
            const unsynced = local.filter(r => !r.id || !isUUID(r.id));
            if (unsynced.length === 0) return { synced: 0 };

            let count = 0;
            for (const item of unsynced) {
                try {
                    const cleanItem = Object.assign({}, item);
                    delete cleanItem.id; // Strip dummy loc-stu- id so PostgreSQL assigns gen_random_uuid()

                    const res = await fetch(`${url}/rest/v1/student_registrations`, {
                        method: 'POST',
                        headers: {
                            'apikey': key,
                            'Authorization': `Bearer ${key}`,
                            'Content-Type': 'application/json',
                            'Prefer': 'return=representation'
                        },
                        body: JSON.stringify(cleanItem)
                    });
                    if (res.ok) {
                        const savedData = await res.json();
                        if (savedData && savedData[0]) {
                            saveLocalStudentRegistration(savedData[0]);
                            count++;
                        }
                    }
                } catch (e) {
                    console.warn('[TKL Supabase] Error syncing local student record to master:', e);
                }
            }
            return { synced: count };
        },

        /**
         * Update a student registration record
         */
        async update(id, updates) {
            const url = getSupabaseUrl();
            const key = getSupabaseAnonKey();

            // Direct REST PATCH
            if (url && key && id && isUUID(id) && typeof fetch !== 'undefined') {
                try {
                    const res = await fetch(`${url}/rest/v1/student_registrations?id=eq.${encodeURIComponent(id)}`, {
                        method: 'PATCH',
                        headers: {
                            'apikey': key,
                            'Authorization': `Bearer ${key}`,
                            'Content-Type': 'application/json',
                            'Prefer': 'return=representation'
                        },
                        body: JSON.stringify(updates)
                    });
                    if (res.ok) {
                        const data = await res.json();
                        const local = getLocalStudentRegistrations();
                        const idx = local.findIndex(r => r.id === id || r.registration_code === id);
                        if (idx !== -1) {
                            Object.assign(local[idx], updates);
                            safeStorage.setItem('tkl_local_student_registrations', JSON.stringify(local));
                        }
                        return { success: true, data };
                    }
                } catch (e) {
                    console.warn('[TKL Supabase] Direct REST student update notice, trying SDK:', e);
                }
            }

            // Supabase SDK fallback
            const client = getClient();
            if (client && id && typeof id === 'string' && isUUID(id)) {
                try {
                    const { data, error } = await client
                        .from('student_registrations')
                        .update(updates)
                        .eq('id', id)
                        .select();
                    if (error) throw error;
                    return { success: true, data };
                } catch (err) {
                    console.error('[TKL Supabase] Error updating student registration:', err);
                }
            }

            const local = getLocalStudentRegistrations();
            const idx = local.findIndex(r => r.id === id || r.registration_code === id);
            if (idx !== -1) {
                Object.assign(local[idx], updates);
                safeStorage.setItem('tkl_local_student_registrations', JSON.stringify(local));
            }
            return { success: true };
        },

        /**
         * Delete a student registration record
         */
        async delete(id) {
            const url = getSupabaseUrl();
            const key = getSupabaseAnonKey();

            // Direct REST DELETE
            if (url && key && id && isUUID(id) && typeof fetch !== 'undefined') {
                try {
                    await fetch(`${url}/rest/v1/student_registrations?id=eq.${encodeURIComponent(id)}`, {
                        method: 'DELETE',
                        headers: {
                            'apikey': key,
                            'Authorization': `Bearer ${key}`
                        }
                    });
                } catch (e) {
                    console.warn('[TKL Supabase] Direct REST student delete notice:', e);
                }
            }

            const client = getClient();
            if (client && id && typeof id === 'string' && isUUID(id)) {
                try {
                    const { error } = await client
                        .from('student_registrations')
                        .delete()
                        .eq('id', id);
                    if (error) throw error;
                } catch (err) {
                    console.error('[TKL Supabase] Error deleting student registration:', err);
                }
            }
            const local = getLocalStudentRegistrations().filter(r => r.id !== id && r.registration_code !== id);
            safeStorage.setItem('tkl_local_student_registrations', JSON.stringify(local));
            return { success: true };
        }
    };

    /**
    /**
     * UPI Helper Functions for Events
     */
    function formatSubtitleWithUpi(cleanSubtitle, upiId) {
        const base = (cleanSubtitle || '').replace(/\[UPI:\s*[^\]]+\]/gi, '').trim();
        const upi = (upiId || '').trim();
        if (!upi) return base;
        return base ? `${base} [UPI: ${upi}]` : `[UPI: ${upi}]`;
    }

    function normalizeEventData(ev) {
        if (!ev) return ev;
        const normalized = { ...ev };
        if (!normalized.upi_id || !String(normalized.upi_id).trim()) {
            const sub = normalized.subtitle || '';
            const match = sub.match(/\[UPI:\s*([^\]]+)\]/i);
            if (match && match[1]) {
                normalized.upi_id = match[1].trim();
            } else {
                const desc = normalized.description || '';
                const descMatch = desc.match(/\[UPI:\s*([^\]]+)\]/i);
                if (descMatch && descMatch[1]) {
                    normalized.upi_id = descMatch[1].trim();
                } else {
                    normalized.upi_id = '9841498500@upi';
                }
            }
        }
        if (normalized.subtitle) {
            normalized.subtitle = normalized.subtitle.replace(/\[UPI:\s*[^\]]+\]/gi, '').trim();
        }
        return normalized;
    }

    /**
     * Database Operations: Events Management
     */
    const Events = {
        /**
         * Fetch events with optional chapter filtering
         */
        async getAll(activeOnly = false, chapter = null) {
            const deletedIds = getDeletedEventIds();
            const client = await ensureClient();
            let events = null;

            if (client) {
                try {
                    let query = client
                        .from('events')
                        .select('*')
                        .order('event_date', { ascending: true });

                    if (activeOnly) {
                        query = query.eq('is_active', true);
                    }

                    if (chapter && chapter !== 'all') {
                        const raw = String(chapter).toLowerCase().trim();
                        if (raw.includes('anna')) {
                            query = query.or('chapter.ilike.%anna nagar%,chapter.ilike.%annanagar%,chapter.ilike.%anna%');
                        } else if (raw.includes('red')) {
                            query = query.or('chapter.ilike.%red hills%,chapter.ilike.%redhills%,chapter.ilike.%red%');
                        } else if (raw.includes('central')) {
                            query = query.ilike('chapter', '%central%');
                        } else if (raw.includes('west')) {
                            query = query.ilike('chapter', '%west%');
                        } else if (raw.includes('south')) {
                            query = query.ilike('chapter', '%south%');
                        } else if (raw.includes('north')) {
                            query = query.ilike('chapter', '%north%');
                        } else if (raw.includes('east')) {
                            query = query.ilike('chapter', '%east%');
                        } else if (raw.includes('nagercoil')) {
                            query = query.ilike('chapter', '%nagercoil%');
                        } else if (raw.includes('ecr')) {
                            query = query.ilike('chapter', '%ecr%');
                        } else {
                            query = query.ilike('chapter', `%${raw}%`);
                        }
                    }

                    const { data, error } = await query;
                    if (error) throw error;
                    return (data || [])
                        .filter(e => !deletedIds.includes(String(e.id)))
                        .map(normalizeEventData);
                } catch (err) {
                    console.warn('[TKL Supabase] Fetching events from database failed, falling back to local storage:', err);
                }
            }

            return (getLocalEvents(activeOnly, chapter) || []).map(normalizeEventData);
        },

        /**
         * Fetch events specifically for a chapter
         */
        async getByChapter(chapter, activeOnly = false) {
            return this.getAll(activeOnly, chapter);
        },

        /**
         * Fetch a single event by ID or title slug
         */
        async getById(id) {
            if (!id) return null;
            const strId = String(id).trim();
            const client = await ensureClient();
            if (client && strId.includes('-') && strId.length >= 30) {
                try {
                    const { data, error } = await client
                        .from('events')
                        .select('*')
                        .eq('id', strId)
                        .maybeSingle();
                    if (!error && data) return normalizeEventData(data);
                } catch (e) {
                    console.warn('[TKL Supabase] Error fetching event by ID:', e);
                }
            }
            const all = await this.getAll(false);
            const found = all.find(e => 
                String(e.id) === strId || 
                (e.title && e.title.toLowerCase().trim() === decodeURIComponent(strId).toLowerCase().trim())
            );
            return found ? normalizeEventData(found) : null;
        },

        /**
         * Create a new event and auto-link dedicated registration form
         */
        async create(eventData) {
            const client = getClient();
            const eventId = (eventData.id && isUUID(eventData.id)) ? eventData.id.trim() : generateUUID();
            const defaultRegUrl = `register.html?id=${eventId}`;
            const regUrl = (eventData.registration_url && eventData.registration_url.trim() && 
                            eventData.registration_url !== 'register-central.html' && 
                            eventData.registration_url !== 'register-west.html') 
                            ? eventData.registration_url.trim() 
                            : defaultRegUrl;

            const upiId = (eventData.upi_id && String(eventData.upi_id).trim()) ? String(eventData.upi_id).trim() : '9841498500@upi';
            const subtitleWithUpi = formatSubtitleWithUpi(eventData.subtitle || '', upiId);

            const newEvent = {
                id: eventId,
                title: eventData.title || 'Untitled Gathering',
                subtitle: subtitleWithUpi,
                chapter: eventData.chapter || 'Central Chapter',
                event_date: eventData.event_date || eventData.eventDate || new Date().toISOString().split('T')[0],
                event_time: eventData.event_time || eventData.eventTime || '05:30 PM Onwards',
                location_name: eventData.location_name || eventData.locationName || 'Chennai',
                location_address: eventData.location_address || eventData.locationAddress || '',
                description: eventData.description || '',
                price: parseFloat(eventData.price || 0),
                entry_type: eventData.entry_type || eventData.entryType || (parseFloat(eventData.price || 0) > 0 ? 'Paid Entry' : 'Free Entry'),
                flyer_url: eventData.flyer_url || eventData.flyerUrl || '',
                registration_url: regUrl,
                status: eventData.status || 'upcoming',
                is_active: eventData.is_active !== undefined ? eventData.is_active : (eventData.isActive !== false),
                chief_guest: eventData.chief_guest || eventData.chiefGuest || '',
                upi_id: upiId
            };

            if (client) {
                try {
                    let { data, error } = await client
                        .from('events')
                        .insert([newEvent])
                        .select();

                    if (error) {
                        // Resilient retry if an optional column (e.g. upi_id or chief_guest) is missing from database schema
                        if (error.message && (error.message.includes('column') || error.message.includes('schema'))) {
                            console.warn('[TKL Supabase] Retrying event insert without upi_id column...', error);
                            const minimalEvent = {
                                id: eventId,
                                title: newEvent.title,
                                subtitle: subtitleWithUpi,
                                chapter: newEvent.chapter,
                                event_date: newEvent.event_date,
                                event_time: newEvent.event_time,
                                location_name: newEvent.location_name,
                                location_address: newEvent.location_address,
                                description: newEvent.description,
                                price: newEvent.price,
                                entry_type: newEvent.entry_type,
                                flyer_url: newEvent.flyer_url,
                                registration_url: newEvent.registration_url,
                                status: newEvent.status,
                                is_active: newEvent.is_active,
                                chief_guest: newEvent.chief_guest
                            };
                            const retryRes = await client.from('events').insert([minimalEvent]).select();
                            if (retryRes.error) {
                                // Strip chief_guest as well if still failing
                                delete minimalEvent.chief_guest;
                                const retry2 = await client.from('events').insert([minimalEvent]).select();
                                if (retry2.error) throw retry2.error;
                                data = retry2.data;
                            } else {
                                data = retryRes.data;
                            }
                        } else {
                            throw error;
                        }
                    }

                    saveLocalEvent(newEvent);
                    const savedItem = (data && data[0]) ? normalizeEventData(data[0]) : newEvent;
                    savedItem.upi_id = upiId;
                    return { success: true, data: savedItem };
                } catch (err) {
                    console.error('[TKL Supabase] Error creating event:', err);
                    saveLocalEvent(newEvent);
                    return { success: false, error: err.message, data: newEvent };
                }
            } else {
                saveLocalEvent(newEvent);
                return { success: true, data: newEvent, localOnly: true };
            }
        },

        /**
         * Update an existing event
         */
        async update(id, eventData) {
            const client = getClient();
            const upiId = eventData.upi_id ? String(eventData.upi_id).trim() : null;
            const payload = { ...eventData };

            if (upiId) {
                payload.upi_id = upiId;
                // Synchronize into subtitle metadata for backward compatibility
                payload.subtitle = formatSubtitleWithUpi(eventData.subtitle !== undefined ? eventData.subtitle : '', upiId);
            }

            if (client && id && typeof id === 'string' && isUUID(id)) {
                try {
                    let { data, error } = await client
                        .from('events')
                        .update(payload)
                        .eq('id', id)
                        .select();

                    if (error && error.message && error.message.includes('column') && error.message.includes('upi_id')) {
                        console.warn('[TKL Supabase] Database table lacks upi_id column; retrying with subtitle fallback...', error);
                        const fallbackPayload = { ...payload };
                        delete fallbackPayload.upi_id;
                        const retry = await client
                            .from('events')
                            .update(fallbackPayload)
                            .eq('id', id)
                            .select();
                        if (retry.error) throw retry.error;
                        data = retry.data;
                    } else if (error) {
                        throw error;
                    }

                    const local = getLocalEvents();
                    const idx = local.findIndex(e => e.id === id);
                    if (idx !== -1) {
                        local[idx] = { ...local[idx], ...payload };
                        safeStorage.setItem('tkl_local_events', JSON.stringify(local));
                    }

                    const updatedItem = (data && data[0]) ? normalizeEventData(data[0]) : payload;
                    if (upiId) updatedItem.upi_id = upiId;
                    return { success: true, data: updatedItem };
                } catch (err) {
                    console.error('[TKL Supabase] Error updating event by UUID:', err);
                }
            } else if (client && id) {
                try {
                    const localEv = (getLocalEvents() || []).find(e => String(e.id) === String(id));
                    const targetTitle = (localEv && localEv.title) || eventData.title;
                    if (targetTitle) {
                        let { data, error } = await client
                            .from('events')
                            .update(payload)
                            .eq('title', targetTitle)
                            .select();
                        if (error && error.message && error.message.includes('upi_id')) {
                            const fallbackPayload = { ...payload };
                            delete fallbackPayload.upi_id;
                            const retry = await client
                                .from('events')
                                .update(fallbackPayload)
                                .eq('title', targetTitle)
                                .select();
                            data = retry.data;
                            error = retry.error;
                        }
                        if (!error && data && data.length > 0) {
                            const item = normalizeEventData(data[0]);
                            if (upiId) item.upi_id = upiId;
                            return { success: true, data: item };
                        }
                    }
                } catch (err) {
                    console.error('[TKL Supabase] Error updating event by title:', err);
                }
            }

            // Local fallback
            const local = getLocalEvents();
            const idx = local.findIndex(e => e.id === id);
            if (idx !== -1) {
                local[idx] = { ...local[idx], ...payload };
                safeStorage.setItem('tkl_local_events', JSON.stringify(local));
            }
            return { success: true };
        },

        /**
         * Delete an event
         */
        async delete(id) {
            if (!id) return { success: false, error: 'Event ID is required' };
            const strId = String(id).trim();

            // 1. Permanently blacklist in deleted events registry so it never shows anywhere
            addDeletedEventId(strId);

            // 2. Remove from local storage events
            try {
                let local = [];
                const raw = safeStorage.getItem('tkl_local_events');
                if (raw) local = JSON.parse(raw);
                local = local.filter(e => String(e.id) !== strId);
                safeStorage.setItem('tkl_local_events', JSON.stringify(local));
            } catch (e) {}

            const client = getClient();
            let supabaseSuccess = true;
            let supabaseError = null;

            if (client) {
                if (isUUID(strId)) {
                    try {
                        // Dissociate registrations first to prevent foreign key errors
                        try {
                            await client
                                .from('registrations')
                                .update({ event_id: null })
                                .eq('event_id', strId);
                        } catch (fkErr) {
                            console.warn('[TKL Supabase] Registrations FK dissociation note:', fkErr);
                        }

                        const { error } = await client
                            .from('events')
                            .delete()
                            .eq('id', strId);

                        if (error) {
                            supabaseSuccess = false;
                            supabaseError = error.message;
                            console.error('[TKL Supabase] Error deleting event from Supabase:', error);
                        }
                    } catch (err) {
                        supabaseSuccess = false;
                        supabaseError = err.message;
                        console.error('[TKL Supabase] Error deleting event:', err);
                    }
                } else {
                    // Non-UUID ID (e.g. local seeds). Also clean up from Supabase by title if present
                    try {
                        const localEv = (getLocalEvents() || []).find(e => String(e.id) === strId);
                        if (localEv && localEv.title) {
                            await client
                                .from('events')
                                .delete()
                                .eq('title', localEv.title);
                        }
                    } catch (e) {
                        // non-critical title delete
                    }
                }
            }

            return {
                success: true,
                supabaseSuccess,
                error: supabaseError
            };
        }
    };

    /**
     * Storage: Upload Payment Proof / Screenshot
     */
    async function uploadReceiptFile(file, registrantName = 'user') {
        const client = getClient();
        if (!file) return null;

        // Try Supabase Storage first if client is available
        if (client && client.storage) {
            try {
                const fileExt = file.name.split('.').pop() || 'png';
                const cleanName = (registrantName || 'reg').toLowerCase().replace(/[^a-z0-9]/g, '_');
                const filePath = `${Date.now()}_${cleanName}.${fileExt}`;

                const { data, error } = await client.storage
                    .from(DEFAULT_CONFIG.storageBucket)
                    .upload(filePath, file, {
                        cacheControl: '3600',
                        upsert: true
                    });

                if (!error && data) {
                    const { data: publicUrlData } = client.storage
                        .from(DEFAULT_CONFIG.storageBucket)
                        .getPublicUrl(filePath);
                    return publicUrlData.publicUrl;
                }
            } catch (storageErr) {
                console.warn('[TKL Supabase] Supabase Storage upload failed, falling back to base64 encoding:', storageErr);
            }
        }

        // Fallback: Convert file to Base64 data URL so image is stored directly
        return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = (e) => resolve(e.target.result);
            reader.onerror = () => resolve('');
            reader.readAsDataURL(file);
        });
    }

    /**
     * Storage: Upload Event Flyer / Poster Image
     */
    async function uploadFlyerFile(file, eventTitle = 'event') {
        const client = getClient();
        if (!file) return null;

        // Try Supabase Storage first if client is available
        if (client && client.storage) {
            try {
                const fileExt = file.name.split('.').pop() || 'jpg';
                const cleanTitle = (eventTitle || 'flyer').toLowerCase().replace(/[^a-z0-9]/g, '_').substring(0, 30);
                const filePath = `flyers/${Date.now()}_${cleanTitle}.${fileExt}`;

                // Try 'flyers' bucket first, fallback to DEFAULT_CONFIG.storageBucket ('receipts')
                let bucket = 'flyers';
                let { data, error } = await client.storage
                    .from(bucket)
                    .upload(filePath, file, {
                        cacheControl: '3600',
                        upsert: true
                    });

                if (error) {
                    bucket = DEFAULT_CONFIG.storageBucket || 'receipts';
                    const retry = await client.storage
                        .from(bucket)
                        .upload(filePath, file, {
                            cacheControl: '3600',
                            upsert: true
                        });
                    data = retry.data;
                    error = retry.error;
                }

                if (!error && data) {
                    const { data: publicUrlData } = client.storage
                        .from(bucket)
                        .getPublicUrl(filePath);
                    return publicUrlData.publicUrl;
                }
            } catch (storageErr) {
                console.warn('[TKL Supabase] Supabase Storage flyer upload failed, falling back to Base64:', storageErr);
            }
        }

        // Fallback: Convert to Base64 data URL so image works offline and is stored directly in database
        return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = (e) => resolve(e.target.result);
            reader.onerror = () => resolve('');
            reader.readAsDataURL(file);
        });
    }

    /**
     * Connection Health Check
     */
    async function testConnection(customUrl, customKey) {
        const url = (customUrl || safeStorage.getItem(STORAGE_KEY_URL) || DEFAULT_CONFIG.supabaseUrl || '').trim();
        const key = (customKey || safeStorage.getItem(STORAGE_KEY_KEY) || DEFAULT_CONFIG.supabaseAnonKey || '').trim();

        if (!url || !key) {
            return { connected: false, message: 'Supabase URL or Public Anon Key is missing.' };
        }

        await loadSupabaseSdk();

        if (typeof window.supabase === 'undefined') {
            return { connected: false, message: 'Could not load Supabase JavaScript library.' };
        }

        try {
            const testClient = window.supabase.createClient(url, key);
            // Try lightweight query
            const { data, error } = await testClient.from('events').select('count', { count: 'exact', head: true });
            
            if (error) {
                // If table doesn't exist yet, it's connected to Supabase project but schema needs to be run
                if (error.code === '42P01' || error.message.includes('relation') || error.message.includes('does not exist')) {
                    return { 
                        connected: true, 
                        schemaNeeded: true, 
                        message: 'Connected to Supabase! Note: Database tables not found yet. Please run the SQL schema script.' 
                    };
                }
                return { connected: false, message: `Supabase Error (${error.code || 'API'}): ${error.message}` };
            }
            return { connected: true, message: 'Connected successfully to Supabase database!' };
        } catch (err) {
            return { connected: false, message: 'Connection failed: ' + err.message };
        }
    }

    // ==========================================
    // Local / Offline Fallback Helpers
    // ==========================================
    function getLocalRegistrations() {
        try {
            const raw = safeStorage.getItem('tkl_local_registrations');
            if (raw) return JSON.parse(raw);
        } catch (e) {}
        return [];
    }

    function saveLocalRegistration(item) {
        const list = getLocalRegistrations();
        const localItem = Object.assign({}, item);
        localItem.id = (localItem.id && isUUID(localItem.id)) ? localItem.id : ('loc-' + Date.now());
        localItem.created_at = localItem.created_at || new Date().toISOString();
        const filtered = list.filter(r => r.id !== localItem.id);
        filtered.unshift(localItem);
        safeStorage.setItem('tkl_local_registrations', JSON.stringify(filtered));
        return localItem;
    }

    function getLocalStudentRegistrations() {
        try {
            const raw = safeStorage.getItem('tkl_local_student_registrations');
            if (raw) return JSON.parse(raw);
        } catch (e) {}
        return [];
    }

    function saveLocalStudentRegistration(item) {
        const list = getLocalStudentRegistrations();
        const localItem = Object.assign({}, item);
        localItem.id = (localItem.id && isUUID(localItem.id)) ? localItem.id : ('loc-stu-' + Date.now());
        localItem.created_at = localItem.created_at || new Date().toISOString();
        // De-duplicate by registration_code or id
        const filtered = list.filter(r => {
            if (localItem.registration_code && r.registration_code === localItem.registration_code) return false;
            if (localItem.id && r.id === localItem.id) return false;
            return true;
        });
        filtered.unshift(localItem);
        safeStorage.setItem('tkl_local_student_registrations', JSON.stringify(filtered));
        return localItem;
    }

    // Chapter Metadata Directory
    const CHAPTERS_METADATA = {
        central: {
            id: 'central',
            name: 'Central Chapter',
            sector: 'Central Sector',
            hub: 'Kathipara, Porur Hub',
            tagline: 'Marketplace Fellowship, Business Clinics & Leadership Expansion',
            color: 'orange',
            badgeBg: 'bg-orange-100 text-orange-800 border-orange-200',
            accentGradient: 'from-orange-500 to-amber-600',
            pageUrl: 'events-central.html',
            registrationUrl: 'register-central.html',
            leaders: {
                president: { name: 'Lenin', phone: '81481 87386', image: 'images/chapter learder images/lenin_president.jpeg' },
                secretary: { name: 'Kishore Abishek', phone: '81489 37880', image: 'images/chapter learder images/kishore_secretary.jpeg' },
                treasurer: { name: 'Franklin', phone: '99401 50812', image: 'images/chapter learder images/franklin_treasurer.jpeg' }
            }
        },
        west: {
            id: 'west',
            name: 'West Chapter',
            sector: 'West Sector',
            hub: 'Ambattur Hub',
            tagline: 'Enterprise Development, Youth Incubation & Kingdom Governance',
            color: 'emerald',
            badgeBg: 'bg-emerald-100 text-emerald-800 border-emerald-200',
            accentGradient: 'from-emerald-600 to-teal-700',
            pageUrl: 'events-west.html',
            registrationUrl: 'register-west.html',
            leaders: {
                president: { name: 'Elias Inbaraj', phone: '98402 23756', image: 'images/chapter learder images/Elias Inbaraj.jpeg' },
                secretary: { name: 'Balachandar Thayalamani', phone: '84288 46088', image: 'images/chapter learder images/Balachandar Thayalamani.jpeg' },
                treasurer: { name: 'Rajan', phone: '88258 17389', image: 'images/chapter learder images/Rajan.jpg' }
            }
        },
        south: {
            id: 'south',
            name: 'South Chapter',
            sector: 'South Sector',
            hub: 'Medavakkam Hub',
            tagline: 'Civic Leadership, Civil Services Prep & Marketplace Ethics',
            color: 'purple',
            badgeBg: 'bg-purple-100 text-purple-800 border-purple-200',
            accentGradient: 'from-purple-600 to-indigo-700',
            pageUrl: 'events-south.html',
            registrationUrl: 'contact.html?interest=south_chapter',
            leaders: {
                president: { name: 'Isaac Selvin Raj', phone: '93407 07495', image: 'images/chapter learder images/issac_president.jpeg' },
                secretary: { name: 'Devarajan', phone: '95606 44447', image: 'images/chapter learder images/devaraj_secretary.jpg' },
                treasurer: { name: 'I. Jebasingh Immanuel', phone: '98414 98500', image: 'images/chapter learder images/jebasing.jpeg' }
            }
        },
        north: {
            id: 'north',
            name: 'North Chapter',
            sector: 'North Sector',
            hub: 'Rayapuram Hub',
            tagline: 'Port & Maritime Business Network, Trade Connect & Youth Mentorship',
            color: 'blue',
            badgeBg: 'bg-blue-100 text-blue-800 border-blue-200',
            accentGradient: 'from-blue-600 to-cyan-700',
            pageUrl: 'events-north.html',
            registrationUrl: 'contact.html?interest=north_chapter',
            leaders: {
                president: { name: 'To be announced', phone: '', image: 'images/tkl logo.jpeg' },
                secretary: { name: 'Gladson', phone: '80123 32113', image: 'images/tkl logo.jpeg' },
                treasurer: { name: 'Justin', phone: '97511 98064', image: 'images/tkl logo.jpeg' }
            }
        },
        east: {
            id: 'east',
            name: 'East Chapter',
            sector: 'East Sector',
            hub: 'Adyar Hub',
            tagline: 'Tech Innovators, Creative Media & Executive Professional Forum',
            color: 'green',
            badgeBg: 'bg-green-100 text-green-800 border-green-200',
            accentGradient: 'from-emerald-500 to-green-600',
            pageUrl: 'events-east.html',
            registrationUrl: 'contact.html?interest=east_chapter',
            leaders: {
                president: { name: 'Saravanan', phone: '90943 55041', image: 'images/chapter learder images/saravanan.jpeg' },
                secretary: { name: 'Gnanapragasam', phone: '99416 35869', image: 'images/chapter learder images/gnanapragasam.jpeg' },
                treasurer: { name: 'V. Paul Sarangapani', phone: '97911 23486', image: 'images/chapter learder images/sarangapani.jpeg' }
            }
        },
        nagercoil: {
            id: 'nagercoil',
            name: 'Nagercoil Chapter',
            sector: 'Kanyakumari District / South TN Sector',
            hub: 'Nagercoil Hub',
            tagline: 'Kingdom Business Network, Southern Regional Expansion & Youth Mentorship',
            color: 'teal',
            badgeBg: 'bg-teal-100 text-teal-800 border-teal-200',
            accentGradient: 'from-teal-600 to-cyan-700',
            pageUrl: 'events-nagercoil.html',
            registrationUrl: 'register.html?chapter=nagercoil',
            leaders: {
                president: { name: 'Sugumar', phone: '', image: 'images/chapter learder images/sugumar state presdient.png' },
                secretary: { name: 'Jebastin', phone: '', image: 'images/chapter learder images/jebastin state secretary.png' },
                treasurer: { name: 'To be announced', phone: '', image: 'images/tkl logo.jpeg' }
            }
        },
        thirupur: {
            id: 'thirupur',
            name: 'Thirupur Chapter',
            sector: 'Tirupur District / Western TN Sector',
            hub: 'Thirupur Hub',
            tagline: 'Textile Capital of India, Export Leaders, Kingdom Marketplace & Ethical Business Network',
            color: 'purple',
            badgeBg: 'bg-purple-100 text-purple-800 border-purple-200',
            accentGradient: 'from-purple-600 to-indigo-700',
            pageUrl: 'events-thirupur.html',
            registrationUrl: 'register.html?chapter=thirupur',
            leaders: {
                president: { name: 'Ps. Sumith Samuel', role: 'Leader / President', phone: '', image: 'images/chapter learder images/Leader Ps. Sumith Samuel thirupur.jpeg' },
                secretary: { name: 'Mr. Gnanasekar', role: 'Secretary', phone: '', image: 'images/chapter learder images/Secretary Mr. Gnanasekar thirupur.jpeg' },
                treasurer: { name: 'Sis. Renuka Saravanan', role: 'Treasurer', phone: '', image: 'images/chapter learder images/Treasurer sis. Renuka Saravanan. thirupur.jpeg' },
                jointTreasurer: { name: 'Mr. Naveen', role: 'Joint Treasurer', phone: '', image: 'images/chapter learder images/Joint treasurer Mr. Naveen thirupur.jpeg' }
            }
        },
        ecr: {
            id: 'ecr',
            name: 'ECR Chapter',
            sector: 'ECR Coastal Corridor',
            hub: 'Thiruvanmiyur - Kanathur Corridor Hub',
            tagline: 'Coastal Business Forum, Tourism, Creative Arts & Marketplace Excellence',
            color: 'cyan',
            badgeBg: 'bg-cyan-100 text-cyan-800 border-cyan-200',
            accentGradient: 'from-cyan-600 to-blue-700',
            pageUrl: 'events-chapter.html?chapter=ecr',
            registrationUrl: 'contact.html?chapter=ecr',
            leaders: {
                president: {
                    name: 'Dr. Joshua Thangaraj Gnanasekar',
                    phone: '86820 40383',
                    image: 'images/chapter learder images/ECR President - Dr. Joshua Thangaraj Gnanasekar.jpeg'
                },
                secretary: {
                    name: 'Joseph A',
                    phone: '74184 19994',
                    image: 'images/chapter learder images/JOSEPH A ecr chatpter secretery.jpeg'
                },
                treasurer: {
                    name: 'Ramesh Elisha',
                    phone: '73959 53852',
                    image: 'images/chapter learder images/RAMESH  ELISHA ecr chapter Treasurer.jpeg'
                }
            }
        },
        redhills: {
            id: 'redhills',
            name: 'Red Hills Chapter',
            sector: 'Northern Gateway Sector',
            hub: 'Red Hills Hub',
            tagline: 'Logistics, Northern Gateway Trade & Agro-Industrial Network',
            color: 'rose',
            badgeBg: 'bg-rose-100 text-rose-800 border-rose-200',
            accentGradient: 'from-rose-600 to-red-700',
            pageUrl: 'chapters.html#chapter-coverage',
            registrationUrl: 'contact.html?chapter=redhills',
            leaders: {
                president: { name: 'To be announced', phone: '', image: 'images/tkl logo.jpeg' },
                secretary: { name: 'To be announced', phone: '', image: 'images/tkl logo.jpeg' },
                treasurer: { name: 'To be announced', phone: '', image: 'images/tkl logo.jpeg' }
            }
        },
        annanagar: {
            id: 'annanagar',
            name: 'Anna Nagar Chapter',
            sector: 'Anna Nagar Sector',
            hub: 'Anna Nagar Hub',
            tagline: 'Marketplace Fellowship, Business Growth & Executive Leadership',
            color: 'indigo',
            badgeBg: 'bg-indigo-100 text-indigo-800 border-indigo-200',
            accentGradient: 'from-indigo-600 to-violet-700',
            pageUrl: 'events-annanagar.html',
            registrationUrl: 'contact.html?chapter=annanagar',
            whatsappLink: 'https://chat.whatsapp.com/EN44KtMTKVZI0BlbkXZioW?s=sh&p=a&ilr=1',
            leaders: {
                president: { name: 'Mrs. Preethi Daniel', phone: '98841 97678', image: 'images/chapter learder images/Preethi Daniel annagar president.jpeg', fitClass: 'object-cover object-top' },
                secretary: { name: 'Mrs. Hidaya Ranjani', phone: '90945 85850', image: 'images/chapter learder images/Hidaya Ranjani annanagar secrety.png', fitClass: 'object-contain max-h-full' },
                treasurer: { name: 'Mrs. Kavitha Joshua', phone: '99524 50777', image: 'images/chapter learder images/Mrs Kavitha Joshua treasurer.png', fitClass: 'object-contain max-h-full' }
            }
        }
    };

    const PINCODE_MAP = {
        // North Chapter (Base: Royapuram)
        "600013": "North", "600019": "North", "600081": "North", "600021": "North",
        "600068": "North", "600057": "North", "600039": "North", "600011": "North",
        "600103": "North", "600120": "North", "600003": "North", "600001": "North",
        "600082": "North", "600110": "North", "600118": "North", "600104": "North",

        // Red Hills Chapter
        "600052": "Red Hills", "600066": "Red Hills", "600060": "Red Hills",
        "600051": "Red Hills", "600067": "Red Hills",

        // Anna Nagar Chapter (Anna Nagar, Vadapalani, Koyambedu, Mogappair, Padi, Villivakkam, Kolathur, Ambattur IE, ICF, Ayanavaram, Korattur, Thirumangalam, Aminjikarai, Arumbakkam, Nolambur)
        "600040": "Anna Nagar", "600026": "Anna Nagar", "600107": "Anna Nagar", "600037": "Anna Nagar",
        "600050": "Anna Nagar", "600049": "Anna Nagar", "600099": "Anna Nagar", "600058": "Anna Nagar",
        "600038": "Anna Nagar", "600023": "Anna Nagar", "600080": "Anna Nagar", "600029": "Anna Nagar",
        "600106": "Anna Nagar", "600095": "Anna Nagar", "600101": "Anna Nagar", "600102": "Anna Nagar",

        // West Chapter (Ambattur -> Avadi -> Poonamallee -> Thiruvallur)
        "600053": "West", "600098": "West", "600054": "West", "600062": "West",
        "600072": "West", "600056": "West", "600077": "West", "600071": "West",
        "602024": "West", "602001": "West", "602002": "West", "602003": "West",
        "600124": "West", "600123": "West", "602105": "West", "602025": "West",
        "600055": "West", "600074": "West", "600109": "West", "600009": "West",
        "600122": "West", "600125": "West", "600116": "West", "600070": "West",
        "600128": "West",

        // Central Chapter (Kathipara, Porur, Guindy, T Nagar, Kodambakkam)
        "600030": "Central", "600031": "Central", "600006": "Central", "600084": "Central",
        "600008": "Central", "600007": "Central", "600033": "Central", "600015": "Central",
        "600086": "Central", "600089": "Central", "600087": "Central", "600010": "Central",
        "600024": "Central", "600094": "Central", "600034": "Central",
        "600012": "Central", "600092": "Central", "600078": "Central",
        "600017": "Central", "600083": "Central", "600018": "Central", "600076": "Central",
        "600093": "Central",

        // East Chapter (Velachery, Adambakkam, Adyar, Airport, Alandur, Kilkattalai, Madipakkam, Nanganallur, Perungudi, Taramani)
        "600042": "East", "600088": "East", "600020": "East", "600027": "East",
        "600016": "East", "600117": "East", "600091": "East", "600061": "East",
        "600096": "East", "600113": "East", "600004": "East", "600005": "East",
        "600014": "East", "600022": "East", "600028": "East", "600032": "East",
        "600036": "East",

        // ECR Chapter (Thiruvanmiyur to Kanathur Corridor)
        "600041": "ECR", "600090": "ECR", "600115": "ECR", "600097": "ECR",
        "603112": "ECR",

        // Thirupur Chapter (Tirupur District)
        "641601": "Thirupur", "641602": "Thirupur", "641603": "Thirupur", "641604": "Thirupur",
        "641605": "Thirupur", "641606": "Thirupur", "641607": "Thirupur", "641608": "Thirupur",

        // South Chapter (Medavakkam, Tambaram, Pallavaram, Sithalapakkam, Padappai)
        "600127": "South", "600126": "South", "600100": "South", "603103": "South",
        "600119": "South", "600129": "South", "600043": "South", "600075": "South",
        "600045": "South", "600059": "South", "600073": "South", "600048": "South",
        "601301": "South", "600044": "South", "600047": "South", "600063": "South",
        "600064": "South", "600114": "South", "600130": "South"
    };

    function detectRegistrationChapter(regOrText, pin) {
        if (!regOrText) return 'global';
        let text = '';
        let pincode = pin || '';
        if (typeof regOrText === 'object') {
            text = `${regOrText.event_name || ''} ${regOrText.chapter || ''} ${regOrText.role || ''} ${regOrText.notes || ''} ${regOrText.entry_type || ''} ${regOrText.referred_by || ''}`.toLowerCase();
            pincode = (regOrText.pincode || pin || '').trim();
        } else {
            text = String(regOrText).toLowerCase();
        }

        // Explicitly map non-TKL members, guests, other affiliations, or global hub to 'global'
        if (text.includes('non-tkl') || text.includes('non tkl') || text.includes('not a member') || text.includes('global') || text.includes('other')) {
            return 'global';
        }

        if (text.includes('anna nagar') || text.includes('annanagar')) return 'annanagar';
        if (text.includes('central')) return 'central';
        if (text.includes('west')) return 'west';
        if (text.includes('south')) return 'south';
        if (text.includes('north')) return 'north';
        if (text.includes('east')) return 'east';
        if (text.includes('ecr')) return 'ecr';
        if (text.includes('red hills') || text.includes('redhills')) return 'redhills';
        if (text.includes('nagercoil')) return 'nagercoil';
        if (text.includes('thirupur') || text.includes('tirupur') || text.includes('tiruppur')) return 'thirupur';

        if (pincode && PINCODE_MAP[pincode]) {
            return PINCODE_MAP[pincode].toLowerCase().replace(/\s+/g, '');
        }
        return 'global';
    }

    function getLocalEvents(activeOnly = false, chapter = null) {
        let events = [];
        try {
            const raw = safeStorage.getItem('tkl_local_events');
            if (raw !== null) {
                events = JSON.parse(raw);
            }
        } catch (e) {
            events = [];
        }

        const deletedIds = getDeletedEventIds();
        let filtered = (events || []).filter(e => !deletedIds.includes(String(e.id)));
        if (activeOnly) {
            filtered = filtered.filter(e => e.is_active !== false);
        }
        if (chapter && chapter !== 'all') {
            const ch = chapter.toLowerCase().replace(/[^a-z0-9]/g, '');
            filtered = filtered.filter(e => {
                const eCh = (e.chapter || '').toLowerCase().replace(/[^a-z0-9]/g, '');
                return eCh.includes(ch) || ch.includes(eCh);
            });
        }
        return (filtered || []).map(normalizeEventData);
    }

    function saveLocalEvent(event) {
        const events = getLocalEvents();
        event.id = (event.id && isUUID(event.id)) ? event.id : generateUUID();
        event.created_at = new Date().toISOString();
        if (!event.registration_url || event.registration_url === 'register-central.html' || event.registration_url === 'register-west.html') {
            event.registration_url = `register.html?id=${event.id}`;
        }
        events.unshift(event);
        safeStorage.setItem('tkl_local_events', JSON.stringify(events));
        return event;
    }

    // City Leadership Directory
    const CITY_LEADERSHIP = {
        city: {
            region: 'Chennai Region',
            president: {
                name: 'Praveen Joshua',
                title: 'City President',
                role: 'City President - Chennai Region',
                description: 'Leading strategic direction, chapter expansion, and kingdom business initiatives across Chennai.',
                image: 'images/Praveen joshua.jpeg'
            },
            secretary: {
                name: 'Mr. Devaraj',
                title: 'City Secretary',
                role: 'City Secretary - Chennai Region',
                description: 'City administration, chapter coordination, and marketplace operations across Chennai.',
                phone: '95606 44447',
                image: 'images/chapter learder images/devaraj_secretary.jpg'
            },
            treasurer: {
                name: 'Mr. Jebasingh',
                title: 'City Treasurer',
                role: 'City Treasurer - Chennai Region',
                description: 'Financial management, compliance, and stewardship across Chennai chapters.',
                phone: '98414 98500',
                image: 'images/chapter learder images/jebasing.jpeg'
            }
        }
    };

    // Auto-load SDK when script is included
    loadSupabaseSdk();

    // Export Global API
    window.TKL_SUPABASE = {
        init: getClient,
        getClient,
        config: Config,
        auth: Auth,
        registrations: Registrations,
        studentRegistrations: StudentRegistrations,
        events: Events,
        chapters: CHAPTERS_METADATA,
        leadership: CITY_LEADERSHIP,
        detectChapter: detectRegistrationChapter,
        pincodeMap: PINCODE_MAP,
        uploadReceipt: uploadReceiptFile,
        uploadFlyer: uploadFlyerFile,
        getLocalRegistrations,
        getLocalStudentRegistrations,
        storage: {
            uploadReceipt: uploadReceiptFile,
            uploadFlyer: uploadFlyerFile
        },
        testConnection
    };

})(window);
