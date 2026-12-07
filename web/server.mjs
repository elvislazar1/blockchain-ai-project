import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';

const rpcUrl = process.env.CARD_RPC_URL ?? 'http://127.0.0.1:8545';
const contract = (process.env.CARD_REGISTRY_ADDRESS ?? '0x5fbdb2315678afecb367f032d93f642f64180aa3').toLowerCase();
const chainId = process.env.CARD_CHAIN_ID ?? '31337';
const atelier = (process.env.CARD_ATELIER_ADDRESS ?? '0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266').toLowerCase();
const host = process.env.CARD_WEB_HOST ?? '127.0.0.1';
const port = Number(process.env.CARD_WEB_PORT ?? process.env.PORT ?? 3000);
const selector = '0xfae1951c'; // cast sig 'getPublications(bytes32)'
const publishers = new Map([
    ['0x70997970c51812dc3a010c7d01b50e0d17dc79c8', 'Contul de test 2'],
    [atelier, 'Atelierul Moșului'],
]);

const ethereumAddress = /^0x[0-9a-f]{40}$/;
if (!ethereumAddress.test(contract)) throw new Error('CARD_REGISTRY_ADDRESS trebuie să fie o adresă Ethereum.');
if (!ethereumAddress.test(atelier)) throw new Error('CARD_ATELIER_ADDRESS trebuie să fie o adresă Ethereum.');
if (!/^\d+$/.test(chainId)) throw new Error('CARD_CHAIN_ID trebuie să fie un număr întreg în baza 10.');
const expectedChainId = BigInt(chainId);

const files = new Map([
    ['/', ['./index.html', 'text/html; charset=utf-8']],
    ['/styles.css', ['./styles.css', 'text/css; charset=utf-8']],
    ['/app.js', ['./app.js', 'text/javascript; charset=utf-8']],
    ['/demo/2026.png', ['../cards/felicitare-atelierul-mosului-2026.png', 'image/png']],
    ['/demo/2027.png', ['../cards/felicitare-atelierul-mosului-2027.png', 'image/png']],
]);

async function rpc(method, params = []) {
    const response = await fetch(rpcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        signal: AbortSignal.timeout(3500),
    });
    if (!response.ok) throw new Error(`Ethereum RPC HTTP ${response.status}`);

    const message = await response.json();
    if (message.error || !Object.hasOwn(message, 'result')) {
        throw new Error(message.error?.message ?? 'Răspuns RPC fără rezultat.');
    }
    return message.result;
}

async function readRegistry(digest) {
    const chain = await rpc('eth_chainId');
    if (BigInt(chain) !== expectedChainId) throw new Error(`Rețeaua are alt chain ID decât ${chainId}.`);

    const data = await rpc('eth_call', [{ to: contract, data: selector + digest.slice(2) }, 'latest']);
    return decodePublications(data);
}

// ABI for one dynamic array of static tuples (address, bool, uint256).
function decodePublications(data) {
    const words = typeof data === 'string' && /^0x(?:[\da-f]{64}){2,}$/i.test(data)
        ? data.slice(2).match(/.{64}/g) : null;
    if (!words || BigInt(`0x${words[0]}`) !== 32n) {
        throw new Error('Contractul nu a returnat lista de înregistrări.');
    }

    const count = (words.length - 2) / 3;
    if (!Number.isInteger(count) || BigInt(`0x${words[1]}`) !== BigInt(count)) {
        throw new Error('Lungimea listei din contract este invalidă.');
    }

    const publications = [];
    for (let index = 2; index < words.length; index += 3) {
        const [addressWord, flagWord, timeWord] = words.slice(index, index + 3);
        const publisher = `0x${addressWord.slice(-40).toLowerCase()}`;
        const flag = BigInt(`0x${flagWord}`);
        const registeredAt = Number(BigInt(`0x${timeWord}`));
        if (!addressWord.startsWith('000000000000000000000000') || flag > 1n || registeredAt > 8.64e12) {
            throw new Error('Înregistrarea din contract are câmpuri invalide.');
        }
        publications.push({ publisher, name: publishers.get(publisher) ?? null, aiGenerated: flag === 1n, registeredAt });
    }
    return publications;
}

function json(response, status, body) {
    response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    response.end(JSON.stringify(body));
}

createServer(async (request, response) => {
    const { pathname, searchParams } = new URL(request.url, 'http://127.0.0.1');
    if (request.method !== 'GET') return json(response, 405, { error: 'Metodă neacceptată.' });

    if (pathname === '/api/verify') {
        const digest = searchParams.get('sha256');
        if (!/^0x[0-9a-f]{64}$/i.test(digest ?? '')) {
            return json(response, 400, { error: 'Amprenta SHA-256 trebuie să aibă 32 de octeți.' });
        }

        try {
            const publications = await readRegistry(digest.toLowerCase());
            return json(response, 200, { publications });
        } catch (error) {
            console.error('Citirea registrului a eșuat.', error.message);
            return json(response, 503, { error: 'Verifică dacă nodul Ethereum răspunde și dacă adresa contractului este corectă.' });
        }
    }

    const asset = files.get(pathname);
    if (!asset) return json(response, 404, { error: 'Pagină inexistentă.' });

    const [file, type] = asset;
    const stream = createReadStream(new URL(file, import.meta.url));
    stream.once('open', () => {
        response.writeHead(200, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' });
        stream.pipe(response);
    });
    stream.once('error', () => {
        if (response.headersSent) response.destroy();
        else json(response, 404, { error: 'Fișierul nu a fost găsit.' });
    });
}).listen(port, host, () => console.log(`Server web pornit pe ${host}:${port}`));
