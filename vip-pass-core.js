/**
 * The Kingdom Leaders (TKL) - ARÉTE'26 VIP Pass Core Engine
 * Shared by vip-govt.html (Maroon), vip-church.html (Green), and vip-business.html (Blue)
 */
(function (window) {
    'use strict';

    const SPONSOR_IMAGE_PATHS = [
        'images/event sponsor/WhatsApp Image 2026-11-29 at 9.41.06 AM.jpeg',
        'images/event sponsor/WhatsApp Image 2026-11-29 at 9.44.47 AM.jpeg',
        'images/event sponsor/WhatsApp Image 2026-11-29 at 9.45.17 AM (1).jpeg',
        'images/event sponsor/WhatsApp Image 2026-11-29 at 9.45.37 AM.jpeg',
        'images/event sponsor/Screenshot 2026-12-01 164134.png'
    ];

    const VIP_THEMES = {
        maroon: {
            key: 'maroon',
            label: 'VIP • IAS / IPS / GOVT OFFICIAL',
            bgHex: '#450a0a',
            accentHex: '#7f1d1d',
            cardBgClass: 'bg-gradient-to-b from-[#7f1d1d] via-[#450a0a] to-[#2a0606]'
        },
        green: {
            key: 'green',
            label: 'VIP • CHURCH / PASTOR / BISHOP',
            bgHex: '#052e16',
            accentHex: '#166534',
            cardBgClass: 'bg-gradient-to-b from-[#166534] via-[#052e16] to-[#021c0d]'
        },
        blue: {
            key: 'blue',
            label: 'VIP • BUSINESS LEADER',
            bgHex: '#172554',
            accentHex: '#1e40af',
            cardBgClass: 'bg-gradient-to-b from-[#1e40af] via-[#172554] to-[#09112e]'
        }
    };

    let currentVipPassData = null;

    function loadImage(src) {
        return new Promise((resolve) => {
            const resolvedSrc = (window.TKL_ASSETS && window.TKL_ASSETS[src]) ? window.TKL_ASSETS[src] : src;
            const img = new Image();
            if (!resolvedSrc.startsWith('data:') && window.location.protocol !== 'file:') {
                img.crossOrigin = 'anonymous';
            }
            img.onload = () => resolve(img);
            img.onerror = () => resolve(null);
            img.src = resolvedSrc;
        });
    }

    function roundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }

    async function handleVipSubmit(e, themeKey) {
        e.preventDefault();
        const name = (document.getElementById('vip-name').value || '').trim();
        const designation = (document.getElementById('vip-designation').value || '').trim();
        const orgEl = document.getElementById('vip-org');
        const phoneEl = document.getElementById('vip-phone');
        const org = orgEl ? orgEl.value.trim() : '';
        const phone = phoneEl ? phoneEl.value.replace(/\D/g, '').slice(-10) : '';

        if (!name || !designation) {
            alert('Please enter both Name and Designation.');
            return;
        }

        const btn = document.getElementById('btn-vip-submit');
        const btnText = document.getElementById('vip-submit-text');
        const origText = btnText.textContent;
        btn.disabled = true;
        btnText.textContent = 'Generating VIP Pass... ⏳';

        const theme = VIP_THEMES[themeKey] || VIP_THEMES.maroon;
        const refId = `ARETE26-V${Date.now().toString().slice(-5)}`;

        const payload = {
            eventName: "ARETE '26 — The Kingdom Leaders Summit",
            entryType: `VIP Pass • ${theme.label}`,
            name: name,
            company: org || designation,
            role: designation,
            phone: phone,
            email: phone ? `${phone}@vip.thekingdomleaders.in` : 'vip@thekingdomleaders.in',
            pincode: '600014',
            isExistingMember: 'Yes',
            referredBy: `VIP (${theme.key.toUpperCase()})`,
            additionalGuests: 0,
            totalCost: 0,
            paymentStatus: 'VIP Complimentary',
            notes: `[ARETE 26 VIP PASS - REF: ${refId}] | Category: ${theme.label} | Designation: ${designation} | Org: ${org || '-'}`
        };

        let savedRemote = false;
        try {
            if (window.TKL_SUPABASE && window.TKL_SUPABASE.registrations && window.TKL_SUPABASE.registrations.save) {
                const saveRes = await window.TKL_SUPABASE.registrations.save(payload);
                if (saveRes && saveRes.success && !saveRes.localOnly) {
                    savedRemote = true;
                }
            }
        } catch (err) {
            console.warn('Supabase VIP client save notice:', err);
        }

        // Direct REST fallback if SDK client was not yet ready
        if (!savedRemote) {
            try {
                const cfg = (window.TKL_SUPABASE && window.TKL_SUPABASE.config) ? window.TKL_SUPABASE.config.get() : {};
                const url = cfg.url || 'https://wbetzpupfslfntdjxpcg.supabase.co';
                const key = cfg.anonKey || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZXR6cHVwZnNsZm50ZGp4cGNnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA2NjE3NjgsImV4cCI6MjEwNjIzNzc2OH0.XPEH78fqfiBkDwrg5jYVWUfpD3Y0KaTDgA4_KM-S51M';
                const res = await fetch(`${url}/rest/v1/registrations`, {
                    method: 'POST',
                    headers: {
                        'apikey': key,
                        'Authorization': 'Bearer ' + key,
                        'Content-Type': 'application/json',
                        'Prefer': 'return=representation'
                    },
                    body: JSON.stringify({
                        event_name: payload.eventName,
                        entry_type: payload.entryType,
                        full_name: payload.name,
                        company: payload.company,
                        role: payload.role,
                        phone: payload.phone,
                        email: payload.email,
                        pincode: payload.pincode,
                        is_existing_member: 'Yes',
                        referred_by: payload.referredBy,
                        additional_guests: 0,
                        total_cost: 0,
                        payment_status: payload.paymentStatus,
                        notes: payload.notes
                    })
                });
                if (res.ok) savedRemote = true;
            } catch (restErr) {
                console.warn('Supabase VIP REST fallback notice:', restErr);
            }
        }

        currentVipPassData = { ...payload, refId, themeKey };
        renderVipPassCard(currentVipPassData);

        btn.disabled = false;
        btnText.textContent = origText;
    }

    function renderVipPassCard(data) {
        const theme = VIP_THEMES[data.themeKey] || VIP_THEMES.maroon;
        const card = document.getElementById('vip-pass-card');
        card.className = `rounded-[22px] overflow-hidden p-6 text-center space-y-5 text-white border border-amber-400/30 ${theme.cardBgClass}`;

        document.getElementById('pass-category-label').textContent = theme.label;
        document.getElementById('pass-name').textContent = data.name;
        document.getElementById('pass-designation').textContent = data.role;
        const orgEl = document.getElementById('pass-org');
        if (orgEl) orgEl.textContent = (data.company && data.company !== data.role) ? data.company : '';
        document.getElementById('pass-ref-id').textContent = data.refId;

        const qrContainer = document.getElementById('pass-qr-container');
        qrContainer.innerHTML = '';
        const scanPayload = `https://thekingdomleaders.in/checkin.html?scan=${encodeURIComponent(data.refId)}`;
        if (typeof window.QRCode !== 'undefined') {
            new window.QRCode(qrContainer, {
                text: scanPayload,
                width: 150,
                height: 150,
                colorDark: '#020617',
                colorLight: '#ffffff',
                correctLevel: window.QRCode.CorrectLevel.M
            });
        }

        const out = document.getElementById('vip-pass-output');
        out.classList.remove('hidden');
        out.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function resetVipForm() {
        document.getElementById('vip-registration-form').reset();
        document.getElementById('vip-pass-output').classList.add('hidden');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    async function generateVipJpgDataUrl() {
        if (!currentVipPassData) return null;
        const data = currentVipPassData;
        const theme = VIP_THEMES[data.themeKey] || VIP_THEMES.maroon;
        const W = 1080;
        const H = 1660;

        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext('2d');

        // Background Gradient matching VIP Color Theme
        const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
        bgGrad.addColorStop(0, theme.accentHex);
        bgGrad.addColorStop(0.55, theme.bgHex);
        bgGrad.addColorStop(1, '#020617');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, W, H);

        // Golden Border
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 8;
        roundRect(ctx, 32, 32, W - 64, H - 64, 40);
        ctx.stroke();

        // TKL Logo at Top Center
        const logoImg = await loadImage('images/tkl logo.jpeg');
        if (logoImg) {
            const logoSize = 96;
            const lx = W / 2;
            const ly = 112;
            ctx.save();
            ctx.beginPath();
            ctx.arc(lx, ly, logoSize / 2, 0, Math.PI * 2);
            ctx.closePath();
            ctx.fillStyle = '#ffffff';
            ctx.fill();
            ctx.clip();
            ctx.drawImage(logoImg, lx - logoSize / 2, ly - logoSize / 2, logoSize, logoSize);
            ctx.restore();

            ctx.beginPath();
            ctx.arc(lx, ly, logoSize / 2, 0, Math.PI * 2);
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 4;
            ctx.stroke();
        }

        // Header
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fcd34d';
        ctx.font = '800 22px system-ui, sans-serif';
        ctx.fillText('THE KINGDOM LEADERS PRESENTS', W / 2, 198);

        ctx.fillStyle = '#ffffff';
        ctx.font = '900 72px Georgia, serif';
        ctx.fillText("ARÉTE '26", W / 2, 274);

        // Category Pill
        ctx.fillStyle = '#fbbf24';
        roundRect(ctx, 160, 304, W - 320, 58, 29);
        ctx.fill();
        ctx.fillStyle = '#020617';
        ctx.font = '900 24px system-ui, sans-serif';
        ctx.fillText(theme.label, W / 2, 342);

        // Delegate Box (Name + Designation)
        ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
        roundRect(ctx, 84, 396, W - 168, 260, 28);
        ctx.fill();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.fillStyle = '#fcd34d';
        ctx.font = '800 20px system-ui, sans-serif';
        ctx.fillText('HONORED VIP DELEGATE', W / 2, 444);

        ctx.fillStyle = '#ffffff';
        ctx.font = '900 54px system-ui, sans-serif';
        ctx.fillText(data.name.toUpperCase().slice(0, 28), W / 2, 514);

        ctx.fillStyle = '#fbbf24';
        ctx.font = '800 32px system-ui, sans-serif';
        ctx.fillText(data.role.toUpperCase().slice(0, 38), W / 2, 570);

        if (data.company && data.company !== data.role) {
            ctx.fillStyle = '#e2e8f0';
            ctx.font = '600 24px system-ui, sans-serif';
            ctx.fillText(data.company.slice(0, 48), W / 2, 616);
        }

        // QR Code Box
        const qrCanvas = document.querySelector('#pass-qr-container canvas');
        const qrSize = 330;
        const qrX = (W - qrSize) / 2;
        const qrY = 696;
        ctx.fillStyle = '#ffffff';
        roundRect(ctx, qrX - 24, qrY - 24, qrSize + 48, qrSize + 48, 28);
        ctx.fill();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 6;
        ctx.stroke();

        if (qrCanvas) {
            ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);
        }

        ctx.fillStyle = '#fcd34d';
        ctx.font = '800 26px monospace';
        ctx.fillText(data.refId, W / 2, qrY + qrSize + 64);

        // Event Date & Venue
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        roundRect(ctx, 84, 1130, W - 168, 108, 22);
        ctx.fill();
        ctx.fillStyle = '#fbbf24';
        ctx.font = '800 23px system-ui, sans-serif';
        ctx.fillText('SATURDAY, 5 DECEMBER 2026  •  5:00 PM – 9:00 PM', W / 2, 1174);
        ctx.fillStyle = '#f1f5f9';
        ctx.font = '600 21px system-ui, sans-serif';
        ctx.fillText('CSI Synod Centre, 5 Whites Rd, Royapettah, Chennai', W / 2, 1212);

        // Event Sponsors Strip
        ctx.fillStyle = '#fcd34d';
        ctx.font = '800 20px system-ui, sans-serif';
        ctx.fillText('OFFICIAL EVENT SPONSORS', W / 2, 1288);

        const loadedSponsors = await Promise.all(SPONSOR_IMAGE_PATHS.map(loadImage));
        const spCount = SPONSOR_IMAGE_PATHS.length;
        const boxW = 168;
        const boxH = 150;
        const gap = 18;
        const startX = (W - (boxW * spCount + gap * (spCount - 1))) / 2;
        const sponsorY = 1314;

        loadedSponsors.forEach((img, idx) => {
            const bx = startX + idx * (boxW + gap);
            ctx.fillStyle = '#ffffff';
            roundRect(ctx, bx, sponsorY, boxW, boxH, 18);
            ctx.fill();
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 3;
            ctx.stroke();

            if (img) {
                const pad = 12;
                const maxW = boxW - pad * 2;
                const maxH = boxH - pad * 2;
                const ratio = Math.min(maxW / img.width, maxH / img.height);
                const dw = img.width * ratio;
                const dh = img.height * ratio;
                ctx.drawImage(img, bx + (boxW - dw) / 2, sponsorY + (boxH - dh) / 2, dw, dh);
            }
        });

        // Assistance Footer
        ctx.fillStyle = '#fde68a';
        ctx.font = '700 24px system-ui, sans-serif';
        ctx.fillText('For any assistance: Jacob Bagyados  •  9444441900', W / 2, 1554);

        return canvas.toDataURL('image/jpeg', 0.95);
    }

    async function downloadVipPassJpg() {
        if (!currentVipPassData) return;
        try {
            const jpgUrl = await generateVipJpgDataUrl();
            const link = document.createElement('a');
            link.href = jpgUrl;
            link.download = `${currentVipPassData.refId}-VIP-Pass.jpg`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        } catch (err) {
            console.warn('Canvas JPG export notice (likely file:// security):', err);
            alert('Direct JPG export requires opening via a web server (https://). Opening Print / Save PDF view instead.');
            window.print();
        }
    }

    async function shareVipPassWhatsApp() {
        if (!currentVipPassData) return;
        const data = currentVipPassData;
        const theme = VIP_THEMES[data.themeKey] || VIP_THEMES.maroon;
        const msg =
            `🏛️ *THE KINGDOM LEADERS — ARÉTE'26 SUMMIT*\n` +
            `*OFFICIAL VIP INVITATION & ENTRY PASS*\n\n` +
            `Dear *${data.name}*,\n` +
            `We are honored to invite you as a *${theme.label}* (${data.role}).\n\n` +
            `🎟️ *VIP Ref:* \`${data.refId}\`\n` +
            `📅 *Date:* Saturday, 5 December 2026 (5:00 PM – 9:00 PM)\n` +
            `📍 *Venue:* CSI Synod Centre, 5 Whites Rd, Royapettah, Chennai`;

        try {
            const jpgUrl = await generateVipJpgDataUrl();
            const fileName = `${data.refId}-VIP-Pass.jpg`;

            if (navigator.share && navigator.canShare) {
                const arr = jpgUrl.split(',');
                const bstr = atob(arr[1]);
                const u8arr = new Uint8Array(bstr.length);
                for (let i = 0; i < bstr.length; i++) u8arr[i] = bstr.charCodeAt(i);
                const file = new File([u8arr], fileName, { type: 'image/jpeg' });
                if (navigator.canShare({ files: [file] })) {
                    await navigator.share({ files: [file], title: `ARÉTE'26 VIP Pass - ${data.name}`, text: msg });
                    return;
                }
            }

            const link = document.createElement('a');
            link.href = jpgUrl;
            link.download = fileName;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        } catch (e) {}

        const waBase = data.phone ? `https://wa.me/91${data.phone}` : 'https://wa.me/';
        window.open(`${waBase}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
    }

    window.TKL_VIP = {
        handleVipSubmit,
        resetVipForm,
        downloadVipPassJpg,
        shareVipPassWhatsApp
    };
})(window);
