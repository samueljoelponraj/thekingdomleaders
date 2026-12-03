/**
 * The Kingdom Leaders (TKL) - ARÉTE'26 Digital JPG Ticket Generator
 * Generates high-resolution (1080x1520) .jpg summit passes with embedded QR codes
 * completely in-browser with zero CORS issues, ready for download and WhatsApp sharing.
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

    /**
     * Helper to draw a rounded rectangle on CanvasRenderingContext2D
     */
    function roundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }

    /**
     * Wrap text cleanly inside maxWidth
     */
    function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
        const words = String(text || '').split(' ');
        let line = '';
        let currentY = y;
        let lineCount = 0;

        for (let n = 0; n < words.length; n++) {
            const testLine = line + words[n] + ' ';
            const metrics = ctx.measureText(testLine);
            if (metrics.width > maxWidth && n > 0) {
                lineCount++;
                if (maxLines && lineCount >= maxLines) {
                    ctx.fillText(line.trim() + '...', x, currentY);
                    return currentY + lineHeight;
                }
                ctx.fillText(line.trim(), x, currentY);
                line = words[n] + ' ';
                currentY += lineHeight;
            } else {
                line = testLine;
            }
        }
        ctx.fillText(line.trim(), x, currentY);
        return currentY + lineHeight;
    }

    /**
     * Create an in-memory QR Code canvas synchronously using qrcodejs
     */
    function createQrCanvas(qrText, size) {
        return new Promise((resolve) => {
            if (typeof window.QRCode === 'undefined') {
                resolve(null);
                return;
            }
            const container = document.createElement('div');
            container.style.position = 'fixed';
            container.style.left = '-9999px';
            container.style.top = '-9999px';
            document.body.appendChild(container);

            try {
                new window.QRCode(container, {
                    text: qrText,
                    width: size,
                    height: size,
                    colorDark: '#020617',
                    colorLight: '#ffffff',
                    correctLevel: window.QRCode.CorrectLevel.M
                });

                setTimeout(() => {
                    const qrCanvas = container.querySelector('canvas');
                    const qrImg = container.querySelector('img');
                    let result = null;
                    if (qrCanvas) {
                        result = qrCanvas;
                    } else if (qrImg) {
                        const c = document.createElement('canvas');
                        c.width = size;
                        c.height = size;
                        c.getContext('2d').drawImage(qrImg, 0, 0, size, size);
                        result = c;
                    }
                    document.body.removeChild(container);
                    resolve(result);
                }, 60);
            } catch (e) {
                if (container.parentNode) document.body.removeChild(container);
                resolve(null);
            }
        });
    }

    /**
     * Extract normalized ticket data from a registration record or raw payload
     */
    function normalizeTicketData(input) {
        if (input && input._normalized) return input;
        const notes = String((input && input.notes) || '');
        let refId = input.refId || input.ref || '';
        if (!refId) {
            const m = notes.match(/ARETE26-[A-Z0-9]{4,10}/i);
            if (m) refId = m[0].toUpperCase();
        }
        if (!refId && input.id) {
            refId = 'ARETE26-' + String(input.id).replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase();
        }
        if (!refId && input.phone) {
            refId = 'ARETE26-' + String(input.phone).replace(/\D/g, '').slice(-6);
        }
        if (!refId) refId = 'ARETE26-000000';

        const fullName = input.fullName || input.full_name || input.name || 'Summit Delegate';
        const company = input.company || input.org || '';
        const role = input.role || '';
        const phone = String(input.phone || '').replace(/\D/g, '').slice(-10);
        const totalGuests = parseInt(input.additionalGuests !== undefined ? input.additionalGuests : (input.additional_guests || 0), 10) || 0;
        const totalParticipants = parseInt(input.totalParticipants || (1 + totalGuests), 10) || 1;
        const totalCost = parseFloat(input.totalCost !== undefined ? input.totalCost : (input.total_cost || 500));
        const paymentStatus = input.paymentStatus || input.payment_status || 'Confirmed';

        let foodSummary = input.foodSummary || '';
        if (!foodSummary) {
            const fm = notes.match(/Food Preference:[^|]*\(Total:\s*([^)]+)\)/i);
            if (fm) foodSummary = fm[1].trim();
        }
        if (!foodSummary) foodSummary = input.foodPreference || 'Standard Dinner';

        let chapter = input.chapter || '';
        if (!chapter) {
            const cm = notes.match(/TKL Chapter:\s*([^|]+)/i) || notes.match(/Chapter:\s*([^|]+)/i);
            if (cm) chapter = cm[1].trim();
        }
        if (!chapter) chapter = input.referred_by || input.referredBy || 'TKL Network';

        const entryLower = String(input.entry_type || input.entryType || '').toLowerCase();
        const refLower = String(input.referred_by || input.referredBy || '').toLowerCase();
        const notesLower = notes.toLowerCase();
        const combinedMeta = `${entryLower} ${refLower} ${notesLower}`;

        let vipTheme = null;
        if (combinedMeta.includes('vip')) {
            if (combinedMeta.includes('maroon') || combinedMeta.includes('ias') || combinedMeta.includes('ips') || combinedMeta.includes('govt')) {
                vipTheme = { key: 'maroon', label: 'VIP • IAS / IPS / GOVT OFFICIAL', bgHex: '#450a0a', accentHex: '#7f1d1d' };
            } else if (combinedMeta.includes('green') || combinedMeta.includes('church') || combinedMeta.includes('pastor') || combinedMeta.includes('bishop')) {
                vipTheme = { key: 'green', label: 'VIP • CHURCH / PASTOR / BISHOP', bgHex: '#052e16', accentHex: '#166534' };
            } else if (combinedMeta.includes('blue') || combinedMeta.includes('business')) {
                vipTheme = { key: 'blue', label: 'VIP • BUSINESS LEADER', bgHex: '#172554', accentHex: '#1e40af' };
            } else {
                vipTheme = { key: 'maroon', label: 'ARÉTE 26 • VIP PASS', bgHex: '#450a0a', accentHex: '#7f1d1d' };
            }
        }

        const isVip = !!vipTheme;
        const category = isVip
            ? vipTheme.label
            : ((input.isExistingMember === 'Yes' || input.is_existing_member === 'Yes' || entryLower.includes('member'))
                ? 'TKL MEMBER PASS'
                : 'DELEGATE PASS');

        const baseUrl = (window.location.origin && window.location.origin !== 'null' && !window.location.origin.startsWith('file'))
            ? window.location.origin
            : 'https://thekingdomleaders.in';
        const scanUrl = `${baseUrl}/checkin.html?scan=${encodeURIComponent(refId)}`;
        const ticketUrl = `${baseUrl}/ticket.html?ref=${encodeURIComponent(refId)}${phone ? '&p=' + encodeURIComponent(phone) : ''}`;

        return {
            _normalized: true,
            refId,
            fullName,
            company,
            role,
            phone,
            totalParticipants,
            totalGuests,
            totalCost,
            paymentStatus,
            foodSummary,
            chapter,
            category,
            isVip,
            vipTheme,
            scanUrl,
            ticketUrl
        };
    }

    /**
     * Generate High-Resolution JPG Ticket Data URL (Normal or Color-Themed VIP Pass)
     */
    async function generateTicketJpgDataUrl(rawData, opts = {}) {
        const data = normalizeTicketData(rawData);
        const skipImages = !!opts.skipImages;

        // If VIP Pass, render using VIP Maroon/Green/Blue layout with TKL Logo & Assistance Footer
        if (data.isVip && data.vipTheme) {
            const theme = data.vipTheme;
            const W = 1080;
            const H = 1660;
            const canvas = document.createElement('canvas');
            canvas.width = W;
            canvas.height = H;
            const ctx = canvas.getContext('2d');

            const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
            bgGrad.addColorStop(0, theme.accentHex);
            bgGrad.addColorStop(0.55, theme.bgHex);
            bgGrad.addColorStop(1, '#020617');
            ctx.fillStyle = bgGrad;
            ctx.fillRect(0, 0, W, H);

            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 8;
            roundRect(ctx, 32, 32, W - 64, H - 64, 40);
            ctx.stroke();

            if (!skipImages) {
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
            }

            ctx.textAlign = 'center';
            ctx.fillStyle = '#fcd34d';
            ctx.font = '800 22px system-ui, sans-serif';
            ctx.fillText('THE KINGDOM LEADERS PRESENTS', W / 2, 198);

            ctx.fillStyle = '#ffffff';
            ctx.font = '900 72px Georgia, serif';
            ctx.fillText("ARÉTE '26", W / 2, 274);

            ctx.fillStyle = '#fbbf24';
            roundRect(ctx, 160, 304, W - 320, 58, 29);
            ctx.fill();
            ctx.fillStyle = '#020617';
            ctx.font = '900 24px system-ui, sans-serif';
            ctx.fillText(theme.label, W / 2, 342);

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
            ctx.fillText(data.fullName.toUpperCase().slice(0, 28), W / 2, 514);

            ctx.fillStyle = '#fbbf24';
            ctx.font = '800 32px system-ui, sans-serif';
            ctx.fillText((data.role || 'VIP GUEST').toUpperCase().slice(0, 38), W / 2, 570);

            if (data.company && data.company !== data.role) {
                ctx.fillStyle = '#e2e8f0';
                ctx.font = '600 24px system-ui, sans-serif';
                ctx.fillText(data.company.slice(0, 48), W / 2, 616);
            }

            const qrCanvas = await createQrCanvas(data.scanUrl, 330);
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

            ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
            roundRect(ctx, 84, 1130, W - 168, 108, 22);
            ctx.fill();
            ctx.fillStyle = '#fbbf24';
            ctx.font = '800 23px system-ui, sans-serif';
            ctx.fillText('SATURDAY, 5 DECEMBER 2026  •  5:00 PM – 9:00 PM', W / 2, 1174);
            ctx.fillStyle = '#f1f5f9';
            ctx.font = '600 21px system-ui, sans-serif';
            ctx.fillText('CSI Synod Centre, 5 Whites Rd, Royapettah, Chennai', W / 2, 1212);

            ctx.fillStyle = '#fcd34d';
            ctx.font = '800 20px system-ui, sans-serif';
            ctx.fillText('OFFICIAL EVENT SPONSORS', W / 2, 1288);

            const loadedSponsors = skipImages ? [] : await Promise.all(SPONSOR_IMAGE_PATHS.map(loadImage));
            const spCount = SPONSOR_IMAGE_PATHS.length;
            const spBoxW = 168;
            const spBoxH = 150;
            const spGap = 18;
            const spStartX = (W - (spBoxW * spCount + spGap * (spCount - 1))) / 2;
            const spY = 1314;

            for (let idx = 0; idx < spCount; idx++) {
                const bx = spStartX + idx * (spBoxW + spGap);
                ctx.fillStyle = '#ffffff';
                roundRect(ctx, bx, spY, spBoxW, spBoxH, 18);
                ctx.fill();
                ctx.strokeStyle = '#fbbf24';
                ctx.lineWidth = 3;
                ctx.stroke();
                const img = loadedSponsors[idx];
                if (img) {
                    const pad = 12;
                    const ratio = Math.min((spBoxW - pad * 2) / img.width, (spBoxH - pad * 2) / img.height);
                    const dw = img.width * ratio;
                    const dh = img.height * ratio;
                    ctx.drawImage(img, bx + (spBoxW - dw) / 2, spY + (spBoxH - dh) / 2, dw, dh);
                }
            }

            ctx.fillStyle = '#fde68a';
            ctx.font = '700 24px system-ui, sans-serif';
            ctx.fillText('For any assistance: Jacob Bagyados  •  9444441900', W / 2, 1554);

            try {
                return canvas.toDataURL('image/jpeg', 0.95);
            } catch (secErr) {
                if (!skipImages) return generateTicketJpgDataUrl(rawData, { skipImages: true });
                throw secErr;
            }
        }

        const W = 1080;
        const H = 1740;

        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext('2d');

        // 1. Deep Obsidian Background
        ctx.fillStyle = '#020617';
        ctx.fillRect(0, 0, W, H);

        // Subtle radial golden ambient glow
        const radGrad = ctx.createRadialGradient(W / 2, 260, 40, W / 2, 260, 650);
        radGrad.addColorStop(0, 'rgba(245, 158, 11, 0.22)');
        radGrad.addColorStop(0.6, 'rgba(180, 83, 9, 0.06)');
        radGrad.addColorStop(1, 'rgba(2, 6, 23, 0)');
        ctx.fillStyle = radGrad;
        ctx.fillRect(0, 0, W, H);

        // 2. Outer Golden Border Frame
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
        ctx.lineWidth = 6;
        roundRect(ctx, 36, 36, W - 72, H - 72, 42);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(251, 191, 36, 0.25)';
        ctx.lineWidth = 2;
        roundRect(ctx, 52, 52, W - 104, H - 104, 32);
        ctx.stroke();

        // 3. Top Header Banner
        const headerGrad = ctx.createLinearGradient(80, 76, W - 80, 210);
        headerGrad.addColorStop(0, '#d97706');
        headerGrad.addColorStop(0.5, '#fbbf24');
        headerGrad.addColorStop(1, '#b45309');
        ctx.fillStyle = headerGrad;
        roundRect(ctx, 76, 76, W - 152, 138, 24);
        ctx.fill();

        ctx.fillStyle = '#020617';
        ctx.textAlign = 'center';
        ctx.font = '800 22px system-ui, -apple-system, sans-serif';
        ctx.fillText('THE KINGDOM LEADERS PRESENTS', W / 2, 124);

        ctx.font = '900 54px Georgia, serif';
        ctx.fillText("ARÉTE '26 SUMMIT", W / 2, 185);

        // 4. Category Badge & Ref ID
        ctx.fillStyle = 'rgba(251, 191, 36, 0.14)';
        roundRect(ctx, 180, 242, W - 360, 56, 28);
        ctx.fill();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.5)';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#fcd34d';
        ctx.font = '800 24px system-ui, -apple-system, sans-serif';
        ctx.fillText(`★  ${data.category}  •  OFFICIAL E-TICKET  ★`, W / 2, 279);

        // 5. Delegate Name & Company
        ctx.fillStyle = '#94a3b8';
        ctx.font = '700 22px system-ui, -apple-system, sans-serif';
        ctx.fillText('DELEGATE NAME', W / 2, 354);

        ctx.fillStyle = '#ffffff';
        ctx.font = '900 52px system-ui, -apple-system, sans-serif';
        let nextY = drawWrappedText(ctx, data.fullName.toUpperCase(), W / 2, 415, W - 180, 62, 2);

        if (data.company || data.role) {
            ctx.fillStyle = '#cbd5e1';
            ctx.font = '600 26px system-ui, -apple-system, sans-serif';
            const orgLine = [data.role, data.company].filter(Boolean).join(' • ');
            nextY = drawWrappedText(ctx, orgLine, W / 2, nextY + 6, W - 200, 34, 1);
        }

        // 6. Info Grid (2x2 Cards)
        const cardY = Math.max(nextY + 26, 495);
        const boxW = 436;
        const boxH = 112;
        const leftX = 88;
        const rightX = 556;

        const cards = [
            { x: leftX, y: cardY, label: 'TICKET REFERENCE', val: data.refId, color: '#fbbf24', mono: true },
            { x: rightX, y: cardY, label: 'TOTAL PASSES', val: `${data.totalParticipants} Delegate${data.totalParticipants > 1 ? 's' : ''}`, color: '#34d399', mono: false },
            { x: leftX, y: cardY + 132, label: 'DINNER PREFERENCE', val: data.foodSummary, color: '#f8fafc', mono: false },
            { x: rightX, y: cardY + 132, label: 'CHAPTER / NETWORK', val: data.chapter.slice(0, 26), color: '#f8fafc', mono: false }
        ];

        cards.forEach(c => {
            ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
            roundRect(ctx, c.x, c.y, boxW, boxH, 20);
            ctx.fill();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
            ctx.lineWidth = 2;
            ctx.stroke();

            ctx.textAlign = 'left';
            ctx.fillStyle = '#94a3b8';
            ctx.font = '700 18px system-ui, -apple-system, sans-serif';
            ctx.fillText(c.label, c.x + 26, c.y + 38);

            ctx.fillStyle = c.color;
            ctx.font = c.mono ? '800 30px monospace' : '800 28px system-ui, -apple-system, sans-serif';
            ctx.fillText(c.val, c.x + 26, c.y + 82);
        });

        // 7. Perforated Ticket Divider
        const divY = cardY + 282;
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
        ctx.lineWidth = 3;
        ctx.setLineDash([14, 14]);
        ctx.beginPath();
        ctx.moveTo(76, divY);
        ctx.lineTo(W - 76, divY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Side cutouts
        ctx.fillStyle = '#020617';
        ctx.beginPath();
        ctx.arc(36, divY, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(W - 36, divY, 26, 0, Math.PI * 2);
        ctx.fill();

        // 8. QR Code Container
        const qrBoxSize = 370;
        const qrBoxX = (W - qrBoxSize) / 2;
        const qrBoxY = divY + 34;

        ctx.fillStyle = '#ffffff';
        roundRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 28);
        ctx.fill();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 6;
        ctx.stroke();

        const qrCanvas = await createQrCanvas(data.scanUrl, 320);
        if (qrCanvas) {
            ctx.drawImage(qrCanvas, qrBoxX + 25, qrBoxY + 25, 320, 320);
        } else {
            ctx.fillStyle = '#020617';
            ctx.textAlign = 'center';
            ctx.font = '800 28px monospace';
            ctx.fillText(data.refId, W / 2, qrBoxY + 190);
        }

        ctx.textAlign = 'center';
        ctx.fillStyle = '#fbbf24';
        ctx.font = '800 22px system-ui, -apple-system, sans-serif';
        ctx.fillText('SCAN THIS QR AT VENUE ENTRANCE DESK', W / 2, qrBoxY + qrBoxSize + 44);

        // 9. Venue & Date Footer Strip
        const footY = 1280;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.95)';
        roundRect(ctx, 88, footY, W - 176, 126, 22);
        ctx.fill();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.fillStyle = '#fbbf24';
        ctx.font = '800 24px system-ui, -apple-system, sans-serif';
        ctx.fillText('SATURDAY, 5 DECEMBER 2026  •  5:00 PM – 9:00 PM', W / 2, footY + 48);

        ctx.fillStyle = '#e2e8f0';
        ctx.font = '600 22px system-ui, -apple-system, sans-serif';
        ctx.fillText('CSI Synod Centre, 5 Whites Rd, Royapettah, Chennai', W / 2, footY + 90);

        // 10. Official Event Sponsors Strip (Normal Pass — no assistance number)
        ctx.fillStyle = '#fcd34d';
        ctx.font = '800 20px system-ui, -apple-system, sans-serif';
        ctx.fillText('OFFICIAL EVENT SPONSORS', W / 2, 1458);

        const loadedSponsors = skipImages ? [] : await Promise.all(SPONSOR_IMAGE_PATHS.map(loadImage));
        const spCount = SPONSOR_IMAGE_PATHS.length;
        const spBoxW = 168;
        const spBoxH = 150;
        const spGap = 18;
        const spStartX = (W - (spBoxW * spCount + spGap * (spCount - 1))) / 2;
        const spY = 1484;

        for (let idx = 0; idx < spCount; idx++) {
            const img = loadedSponsors[idx];
            const bx = spStartX + idx * (spBoxW + spGap);
            ctx.fillStyle = '#ffffff';
            roundRect(ctx, bx, spY, spBoxW, spBoxH, 18);
            ctx.fill();
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 3;
            ctx.stroke();

            if (img) {
                const pad = 12;
                const maxW = spBoxW - pad * 2;
                const maxH = spBoxH - pad * 2;
                const ratio = Math.min(maxW / img.width, maxH / img.height);
                const dw = img.width * ratio;
                const dh = img.height * ratio;
                ctx.drawImage(img, bx + (spBoxW - dw) / 2, spY + (spBoxH - dh) / 2, dw, dh);
            }
        }

        try {
            return canvas.toDataURL('image/jpeg', 0.95);
        } catch (secErr) {
            if (!skipImages) return generateTicketJpgDataUrl(rawData, { skipImages: true });
            throw secErr;
        }
    }

    /**
     * Download the generated JPG ticket image
     */
    async function downloadTicketJpg(rawData) {
        const data = normalizeTicketData(rawData);
        const dataUrl = await generateTicketJpgDataUrl(data);
        const link = document.createElement('a');
        link.href = dataUrl;
        link.download = data.isVip ? `${data.refId}-VIP-Pass.jpg` : `${data.refId}-Ticket.jpg`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        return dataUrl;
    }

    /**
     * Convert Data URL to File object for Web Share API
     */
    function dataUrlToFile(dataUrl, filename) {
        const arr = dataUrl.split(',');
        const mime = arr[0].match(/:(.*?);/)[1];
        const bstr = atob(arr[1]);
        let n = bstr.length;
        const u8arr = new Uint8Array(n);
        while (n--) {
            u8arr[n] = bstr.charCodeAt(n);
        }
        return new File([u8arr], filename, { type: mime });
    }

    /**
     * Build official WhatsApp message text (no ticket link — JPG image is attached)
     */
    function buildWhatsAppMessage(rawData) {
        const data = normalizeTicketData(rawData);
        return (
            `🏛️ *THE KINGDOM LEADERS — ARÉTE'26 SUMMIT*\n` +
            `*OFFICIAL ${data.isVip ? 'VIP ' : ''}DELEGATE TICKET & ENTRY PASS*\n\n` +
            `Dear *${data.fullName}*,\n` +
            `Your registration for *ARÉTE'26 Leadership Summit* is confirmed!\n\n` +
            `🎟️ *Ticket Ref:* \`${data.refId}\`\n` +
            `👤 *Delegate:* ${data.fullName}\n` +
            `👥 *Total Passes:* ${data.totalParticipants} Delegate${data.totalParticipants > 1 ? 's' : ''}\n` +
            `🍽️ *Dinner:* ${data.foodSummary}\n` +
            `📅 *Date:* Saturday, 5 December 2026 (5:00 PM – 9:00 PM)\n` +
            `📍 *Venue:* CSI Synod Centre, Royapettah, Chennai\n\n` +
            `*(Please find your Official E-Ticket JPG attached. Present your Ticket QR Code or Phone Number at the entrance desk for instant check-in).*`
        );
    }

    /**
     * Copy image Data URL to clipboard as PNG so desktop users can Ctrl+V straight into WhatsApp
     */
    async function copyDataUrlImageToClipboard(dataUrl) {
        if (!navigator.clipboard || !navigator.clipboard.write || typeof window.ClipboardItem === 'undefined') return false;
        try {
            const img = await new Promise((resolve, reject) => {
                const i = new Image();
                i.onload = () => resolve(i);
                i.onerror = reject;
                i.src = dataUrl;
            });
            const c = document.createElement('canvas');
            c.width = img.width;
            c.height = img.height;
            c.getContext('2d').drawImage(img, 0, 0);
            const pngBlob = await new Promise(res => c.toBlob(res, 'image/png'));
            if (pngBlob) {
                await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': pngBlob })]);
                return true;
            }
        } catch (e) {}
        return false;
    }

    /**
     * Send JPG Ticket via WhatsApp:
     * - Mobile: Shares the .jpg File directly via navigator.share()
     * - Desktop: Downloads the .jpg file, copies image to clipboard (Ctrl+V ready), and opens WhatsApp chat
     */
    async function shareTicketViaWhatsApp(rawData, options = {}) {
        const data = normalizeTicketData(rawData);
        const dataUrl = await generateTicketJpgDataUrl(data);
        const fileName = data.isVip ? `${data.refId}-VIP-Pass.jpg` : `${data.refId}-Ticket.jpg`;
        const messageText = buildWhatsAppMessage(data);

        // Try native Web Share API with JPG file attachment (Mobile Android/iOS)
        if (!options.forceDesktopWhatsApp && navigator.share && navigator.canShare) {
            try {
                const file = dataUrlToFile(dataUrl, fileName);
                if (navigator.canShare({ files: [file] })) {
                    await navigator.share({
                        files: [file],
                        title: `ARÉTE'26 Ticket - ${data.fullName}`,
                        text: messageText
                    });
                    return { method: 'web-share-jpg', dataUrl };
                }
            } catch (shareErr) {
                if (shareErr && shareErr.name === 'AbortError') {
                    return { method: 'cancelled', dataUrl };
                }
                console.warn('[TKL Ticket] Web Share fallback to wa.me:', shareErr);
            }
        }

        // Desktop / Fallback: Download JPG, copy image to clipboard (for Ctrl+V), and open WhatsApp chat
        const link = document.createElement('a');
        link.href = dataUrl;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        await copyDataUrlImageToClipboard(dataUrl);

        const waBase = data.phone ? `https://wa.me/91${data.phone}` : `https://wa.me/`;
        const waUrl = `${waBase}?text=${encodeURIComponent(messageText)}`;
        window.open(waUrl, '_blank', 'noopener');

        return { method: 'download-and-wa', dataUrl, fileName };
    }

    window.TKL_TICKET = {
        normalizeTicketData,
        generateTicketJpgDataUrl,
        downloadTicketJpg,
        shareTicketViaWhatsApp,
        buildWhatsAppMessage
    };
})(window);
