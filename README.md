# Verificatorul de felicitări al Atelierului Moșului

Aplicația verifică dacă amprenta SHA-256 a unei felicitări apare într-un registru Ethereum și afișează conturile care au înregistrat-o. Browserul calculează amprenta din fișier. Serverul Node.js citește contractul Solidity prin JSON-RPC. Imaginea aleasă rămâne în browser.

- `src/CardRegistry.sol` conține contractul de înregistrare și verificare.
- `web/` conține serverul și interfața fără dependențe npm.
- `cards/` conține originalul din 2026 și copia din 2027, create cu AI pentru demo.

## Demo local

Ai nevoie de Node.js și [Foundry](https://getfoundry.sh/introduction/installation/). Rulează comenzile din rădăcina repository-ului.

1. În primul terminal, pornește Anvil cu două conturi de test. Lasă terminalul deschis.

   ```powershell
   anvil --host 127.0.0.1 --port 8545 --chain-id 31337 --accounts 2 --state ./card-chain.json --state-interval 5
   ```

2. În al doilea terminal PowerShell, publică contractul din primul cont. Copiază adresa afișată la `Deployed to`.

   ```powershell
   $rpc = 'http://127.0.0.1:8545'
   $accounts = cast rpc eth_accounts --rpc-url $rpc | ConvertFrom-Json
   $atelier = $accounts[0]
   forge create --rpc-url $rpc --from $atelier --unlocked --broadcast src/CardRegistry.sol:CardRegistry
   ```

3. Configurează adresa copiată, înregistrează amprenta originalului și pornește serverul.

   ```powershell
   $env:CARD_REGISTRY_ADDRESS = '<adresa de la Deployed to>'
   $env:CARD_ATELIER_ADDRESS = $atelier
   $digest = '0x' + (Get-FileHash ./cards/felicitare-atelierul-mosului-2026.png -Algorithm SHA256).Hash.ToLowerInvariant()
   cast send --rpc-url $rpc --from $atelier --unlocked $env:CARD_REGISTRY_ADDRESS 'register(bytes32,bool)' $digest true
   node ./web/server.mjs
   ```

4. Deschide [aplicația locală](http://127.0.0.1:3000). **Original · 2026** afișează contul Atelierului. **Copie · 2027** afișează „Fișierul nu apare în registru”.

Contractul permite o singură înregistrare per cont pentru fiecare amprentă. La repornirea unui demo salvat, poți reutiliza contractul și înregistrarea existente, cu aceeași adresă.

## Configurare pentru deploy

Comanda de pornire este `npm start`. Pe noua rețea Ethereum, publică instanța contractului și înregistrează din nou amprenta originalului. Setează variabilele de mai jos la pornirea serverului.

| Variabilă | Rol | Valoare locală implicită |
| --- | --- | --- |
| `CARD_RPC_URL` | Endpointul JSON-RPC de citire | `http://127.0.0.1:8545` |
| `CARD_CHAIN_ID` | ID-ul rețelei scris în baza 10 | `31337` |
| `CARD_REGISTRY_ADDRESS` | Adresa contractului după deploy | Prima adresă de contract a contului Anvil folosit în demo |
| `CARD_ATELIER_ADDRESS` | Adresa pe care aplicația o afișează ca „Atelierul Moșului” | Primul cont de test Anvil |
| `CARD_WEB_HOST` | Adresa pe care ascultă serverul web | `127.0.0.1` |
| `CARD_WEB_PORT` | Portul serverului web | `PORT`, dacă este setat, sau `3000` |

Într-un container, setează `CARD_WEB_HOST=0.0.0.0`. Servește pagina prin HTTPS la o adresă publică, iar nodul Ethereum poate rămâne accesibil doar din rețeaua privată. Browserul are nevoie de un context securizat pentru Web Crypto. Într-un demo cu două noduri sincronizate, poți trimite tranzacția prin nodul A și seta `CARD_RPC_URL` către nodul B.
