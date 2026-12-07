const fileInput = document.querySelector('#file');
const dropzone = document.querySelector('#dropzone');
const sampleButtons = [...document.querySelectorAll('.sample')];
const preview = document.querySelector('#preview');
const previewError = document.querySelector('#preview-error');
const caption = document.querySelector('#file-caption');
const status = document.querySelector('#status');
const resultData = document.querySelector('#result-data');
const digestField = document.querySelector('#digest');
const publicationList = document.querySelector('#publications');
const dateFormat = new Intl.DateTimeFormat('ro-RO', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Bucharest',
});

let activeRequest;
let previewUrl;

function showStatus(state, message) {
    status.dataset.state = state;
    status.textContent = message;
}

function showPreview(file) {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(file);
    preview.alt = `Previzualizare pentru ${file.name}`;
    preview.hidden = false;
    previewError.hidden = true;
    preview.src = previewUrl;
    caption.textContent = file.name;
}

function showPublications(publications) {
    for (const { publisher, name, aiGenerated, registeredAt } of publications) {
        const row = document.createElement('li');
        row.className = 'publication';
        const label = document.createElement('strong');
        label.textContent = name ?? 'Cont Ethereum';
        const address = document.createElement('code');
        address.textContent = publisher;
        const details = document.createElement('small');
        const declaration = aiGenerated ? 'Declarat ca generat cu AI' : 'Declarat ca negenerat cu AI';
        details.textContent = `${declaration} · ${dateFormat.format(registeredAt * 1000)}`;
        row.append(label, address, details);
        publicationList.append(row);
    }
}

async function sha256(file) {
    const bytes = await file.arrayBuffer();
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    return `0x${[...hash].map(byte => byte.toString(16).padStart(2, '0')).join('')}`;
}

async function verify(loadFile, sampleButton) {
    activeRequest?.abort();
    const request = new AbortController();
    activeRequest = request;
    for (const button of sampleButtons) button.setAttribute('aria-pressed', String(button === sampleButton));

    resultData.hidden = true;
    publicationList.replaceChildren();
    showStatus('waiting', 'Verific felicitarea…');

    try {
        const file = await loadFile(request.signal);
        if (request.signal.aborted) return;
        if (!/\.(png|jpe?g|webp)$/i.test(file.name) || file.size === 0) {
            throw new Error('Alege un fișier PNG, JPG sau WebP cu conținut.');
        }

        showPreview(file);
        const digest = await sha256(file);
        if (request.signal.aborted) return;
        digestField.textContent = digest;
        resultData.hidden = false;

        const response = await fetch(`/api/verify?sha256=${digest}`, { signal: request.signal });
        const result = await response.json();
        if (request.signal.aborted) return;
        if (!response.ok) throw new Error(result.error);

        const publications = result.publications;
        if (publications.length) {
            showPublications(publications);
            showStatus('found', 'Amprentă găsită în registru.');
        } else {
            showStatus('missing', 'Fișierul nu apare în registru.');
        }
    } catch (error) {
        if (!request.signal.aborted) {
            const message = error instanceof TypeError ? 'Conexiunea cu pagina locală nu este disponibilă.' : error.message;
            showStatus('error', message);
        }
    }
}

document.querySelector('#pick').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => {
    const [file] = fileInput.files;
    if (file) verify(() => file);
    fileInput.value = '';
});

dropzone.addEventListener('dragover', event => {
    event.preventDefault();
    dropzone.dataset.dragging = 'true';
});
dropzone.addEventListener('dragleave', event => {
    if (!dropzone.contains(event.relatedTarget)) delete dropzone.dataset.dragging;
});
dropzone.addEventListener('drop', event => {
    event.preventDefault();
    delete dropzone.dataset.dragging;
    const [file] = event.dataTransfer.files;
    if (file) verify(() => file);
});

for (const button of sampleButtons) {
    button.addEventListener('click', () => verify(async signal => {
        const { year } = button.dataset;
        const response = await fetch(`/demo/${year}.png`, { signal });
        if (!response.ok) throw new Error('Fișierul exemplu este indisponibil.');
        return new File([await response.blob()], `felicitare-atelierul-mosului-${year}.png`, { type: 'image/png' });
    }, button));
}

preview.addEventListener('error', () => {
    preview.hidden = true;
    previewError.hidden = false;
});
