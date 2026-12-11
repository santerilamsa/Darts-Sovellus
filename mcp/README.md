# Ääniohjaus ja MCP

## Ääniohjaus selaimessa
Avaa paikallinen x01-peli ja paina **Ääniohjaus** (Chrome tai Edge; selain lähettää puheen omaan tunnistuspalveluunsa).

| Sano | Mitä tapahtuu |
|---|---|
| "heitin 85" / "85" | kirjaa vuoron summan ja kertoo, mitä jää |
| "tripla 10", "tupla 20", "sinkku 5", "bull", "huti" | kirjaa yksittäisen tikan (tai 2–3 kerralla) |
| "kahdella tikalla" | vahvistaa lopetuksen tikkamäärän |
| "yli" | kirjaa bustin |
| "peru" | peruu edellisen kirjauksen |
| "paljonko jäljellä" | kertoo tilanteen ja lopetusreitin |

## MCP-palvelin
Työkalut: `record_throw`, `get_checkout_suggestion`, `undo_last_throw`.

1. Lisää palvelin agentille (Claude Code, projektin juuressa):

```powershell
claude mcp add darts -- node mcp/server.mjs
```

2. Käynnistä sovellus (`npm run dev`), avaa x01-peli ja paina **Tekoälyagentti (MCP)**.
3. Pyydä agenttia esimerkiksi: "Kirjaa 85", "Kirjaa lopetus 40 kahdella tikalla" tai "Miten lopetan 116?"

Silta kuuntelee vain osoitteessa `127.0.0.1:3917` ja hyväksyy vain paikallisen sovelluksen. Se ei toimi julkaistulla sivulla.
