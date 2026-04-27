## Objectif

Ajouter DHL Express (MyDHL API) comme 3ᵉ transporteur auto-tracké, à côté de UPS et FedEx. Même UX, même cron, même UI : tu n'auras rien à apprendre côté front, seules les credentials DHL changent.

---

## Étape 1 — Obtenir l'accès DHL Express MyDHL API (à faire par toi)

DHL Express utilise un compte développeur séparé du compte client classique.

1. Aller sur **https://developer.dhl.com**, créer un compte (gratuit)
2. Dans le portail dev → "Apps" → "Create new app"
3. Sélectionner l'API **"DHL Express - MyDHL API"** (pas "Shipment Tracking - Unified")
4. Remplir : nom de l'app (ex. "FivesLine TMS"), description, ton numéro de compte DHL Express (Account Number à 9 chiffres — celui de ton contrat DHL transport)
5. DHL valide la demande sous 1 à 5 jours ouvrés
6. Une fois approuvée → tu reçois :
   - **API Key** (= username pour Basic Auth)
   - **API Secret** (= password pour Basic Auth)
   - Accès à l'endpoint test puis prod

Note : MyDHL API utilise **Basic Auth** (pas OAuth comme UPS/FedEx). C'est plus simple à intégrer mais demande de protéger les credentials côté serveur uniquement.

Pendant l'attente d'approbation, on peut développer en mode test (sandbox) avec des credentials de démo fournis automatiquement à la création de l'app.

---

## Étape 2 — Configurer 3 secrets dans Lovable Cloud (quand tu auras les credentials)

- `DHL_API_KEY` — l'API Key DHL Express
- `DHL_API_SECRET` — le secret correspondant
- `DHL_ENVIRONMENT` — `sandbox` pendant le développement, `production` ensuite

---

## Étape 3 — Code à ajouter / modifier

### Nouveau fichier : `src/lib/dhl-sync.server.ts`
Strict miroir de `fedex-sync.server.ts` :
- `getDhlAuthHeader()` : construit `Basic base64(key:secret)`, pas de cache token nécessaire
- `mapDhlStatus()` : mappe les `statusCode` DHL (`pre-transit`, `transit`, `delivered`, `failure`, `unknown`) + descriptions vers ton enum `shipment_status`
- `syncDhlShipment(shipment)` : appelle `GET /track/shipments?trackingNumber=...&service=express`, dédoublonne via `external_event_id` = `dhl:{tracking}:{timestamp}:{statusCode}`, insère les nouveaux events, met à jour `shipments.status`, `last_tracked_at`, `last_tracking_error`, `actual_delivery`
- `syncAllActiveDhlShipments()` : même requête Supabase que UPS/FedEx mais filtrée sur `carrier = 'dhl'`

### Nouveau type d'event source
Migration SQL pour étendre l'enum source des events (si c'est un enum côté DB) ou simplement étendre le type TS si c'est text. À vérifier sur la table `shipment_events`.

### Modifier `src/lib/shipment-meta.ts`
- Ajouter `"dhl_api"` à `EventSource`
- Ajouter `dhl_api: "DHL API"` dans `SOURCE_LABEL` et `SOURCE_TONE`
- Ajouter `"dhl"` à `API_TRACKED_CARRIERS`
- DHL est déjà présent dans `CARRIER_BADGE_COLORS` (jaune #ffcc00)

### Modifier `src/lib/ups.functions.ts`
- Importer `syncDhlShipment`, `syncAllActiveDhlShipments`
- Ajouter `if (s.carrier === "dhl") return await syncDhlShipment(s);` dans `syncShipmentTracking`
- Ajouter `syncAllActiveDhlShipments()` dans le `Promise.all` de `syncAllUpsTracking`

### Modifier `src/routes/hooks/refresh-tracking.ts`
- Ajouter `syncAllActiveDhlShipments()` dans le `Promise.all` du cron

### Vérifier que DHL existe dans la table `carriers`
Sinon `INSERT INTO carriers (code, name, supported_modes, ...)` avec `code='dhl'`, `name='DHL Express'`, mode `courier`, et un `tracking_url_template` (`https://www.dhl.com/global-en/home/tracking/tracking-express.html?tracking-id={tracking_number}`).

---

## Étape 4 — Tests

1. Créer une shipment de test avec `carrier='dhl'` + un vrai numéro DHL
2. Cliquer "Sync tracking" sur la fiche shipment → vérifier que les events apparaissent
3. Déclencher manuellement le cron `tms-refresh-tracking-4h` pour valider le batch
4. Vérifier les logs côté Lovable Cloud en cas d'erreur 401/404

---

## Détails techniques (pour référence)

- **Endpoint MyDHL API tracking** : `GET https://express.api.dhl.com/mydhlapi/{test|}/track/shipments?trackingNumber=XXX`
- **Auth header** : `Authorization: Basic <base64(API_KEY:API_SECRET)>`
- **Header obligatoire** : `Message-Reference` (UUID v4 unique par requête, traçabilité côté DHL)
- **Réponse** : `shipments[0].events[]` avec `date`, `time`, `typeCode`, `description`, `serviceArea[]` (pour la location)
- **Mapping statuts DHL → enum** :
  - `OK` / typeCode `OK` ou description "delivered" → `delivered`
  - typeCode `WC` (with courier) ou "out for delivery" → `out_for_delivery`
  - typeCode `PU` ou "picked up" → `picked_up`
  - typeCode `PL` (planned) ou "shipment information received" → `booked`
  - typeCode `CC` ou "customs" → `customs`
  - typeCode `MC`, `BA`, `DM` ou "exception"/"missed" → `exception`
  - typeCode `AF`/`DF`/`PD`/`OH` (arrival/departure/processed at facility) → `in_transit`
  - défaut → `in_transit`
- **Rate limit DHL** : 250 req/min en prod, 50/min en sandbox → le `for` séquentiel actuel est sûr

---

## Question avant de démarrer

Veux-tu que je commence **dès maintenant** avec les credentials sandbox de DHL (qui sont auto-générées à la création de l'app dev), ou préfères-tu attendre l'approbation production pour ne coder qu'une seule fois ?

L'avantage de démarrer en sandbox : tout est prêt et testé le jour où l'approbation prod arrive — il suffira de changer `DHL_ENVIRONMENT` de `sandbox` à `production`.