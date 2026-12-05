// Serveur du portfolio : sert le site (dossier Front) et reçoit les messages du formulaire de contact.
// Chaque message est enregistré dans une base SQLite (Back/data/messages.db) puis envoyé par mail.

const path = require("node:path");
const fs = require("node:fs");
const { DatabaseSync } = require("node:sqlite");
const express = require("express");
const rateLimit = require("express-rate-limit");
const nodemailer = require("nodemailer");

const PORT = process.env.PORT || 3000;
const DOSSIER_FRONT = path.join(__dirname, "..", "Front");
const DOSSIER_DATA = path.join(__dirname, "data");

/* ---------- Base de données ---------- */
fs.mkdirSync(DOSSIER_DATA, { recursive: true });
const db = new DatabaseSync(path.join(DOSSIER_DATA, "messages.db"));
db.exec(`
    CREATE TABLE IF NOT EXISTS messages (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        nom        TEXT    NOT NULL,
        email      TEXT    NOT NULL,
        entreprise TEXT,
        message    TEXT    NOT NULL,
        ip         TEXT,
        mail_envoye INTEGER NOT NULL DEFAULT 0,
        cree_le    TEXT    NOT NULL DEFAULT (datetime('now'))
    )
`);
// Requêtes préparées : les données du visiteur ne sont jamais concaténées dans le SQL (pas d'injection SQL).
const insererMessage = db.prepare(
    "INSERT INTO messages (nom, email, entreprise, message, ip) VALUES (?, ?, ?, ?, ?)"
);
const marquerEnvoye = db.prepare("UPDATE messages SET mail_envoye = 1 WHERE id = ?");

/* ---------- Envoi des mails ---------- */
const mailConfigure = Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
const transporteur = mailConfigure
    ? nodemailer.createTransport({
          host: process.env.SMTP_HOST || "smtp.gmail.com",
          port: Number(process.env.SMTP_PORT || 465),
          secure: Number(process.env.SMTP_PORT || 465) === 465,
          auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      })
    : null;

if (!mailConfigure) {
    console.warn("⚠️  SMTP non configuré (voir .env.example) : les messages seront seulement enregistrés en base.");
}

/* ---------- Application ---------- */
const app = express();
app.disable("x-powered-by");

// En-têtes de sécurité (CSP stricte : aucun script inline ni ressource externe autorisés)
app.use((req, res, next) => {
    res.set({
        "Content-Security-Policy":
            "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'self'",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "strict-origin-when-cross-origin",
        "X-Frame-Options": "DENY",
    });
    next();
});

app.use(express.json({ limit: "10kb" }));
app.use(express.static(DOSSIER_FRONT));

// Anti-spam : 5 messages max par IP toutes les 15 minutes
const limiteur = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { ok: false, erreur: "Trop de messages envoyés. Réessayez dans quelques minutes." },
});

const EMAIL_VALIDE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function nettoyer(valeur, max) {
    return typeof valeur === "string" ? valeur.trim().slice(0, max) : "";
}

app.post("/api/contact", limiteur, async (req, res) => {
    // Champ piège invisible : un humain le laisse vide, un robot le remplit
    if (req.body.site) {
        return res.json({ ok: true });
    }

    const nom = nettoyer(req.body.nom, 100);
    const email = nettoyer(req.body.email, 200);
    const entreprise = nettoyer(req.body.entreprise, 150);
    const message = nettoyer(req.body.message, 5000);

    if (nom.length < 2 || !EMAIL_VALIDE.test(email) || message.length < 10) {
        return res.status(400).json({
            ok: false,
            erreur: "Merci d'indiquer votre nom, un email valide et un message d'au moins 10 caractères.",
        });
    }

    let id;
    try {
        id = insererMessage.run(nom, email, entreprise || null, message, req.ip).lastInsertRowid;
    } catch (err) {
        console.error("Erreur base de données :", err);
        return res.status(500).json({ ok: false, erreur: "Erreur serveur, réessayez plus tard." });
    }

    if (transporteur) {
        try {
            await transporteur.sendMail({
                from: `"Portfolio" <${process.env.SMTP_USER}>`,
                to: process.env.MAIL_DESTINATAIRE || process.env.SMTP_USER,
                replyTo: email, // "Répondre" dans Gmail répond directement au recruteur
                subject: `📩 Portfolio : message de ${nom}${entreprise ? ` (${entreprise})` : ""}`,
                text: `Nom : ${nom}\nEmail : ${email}\nEntreprise : ${entreprise || "-"}\n\n${message}`,
            });
            marquerEnvoye.run(id);
        } catch (err) {
            // Le message reste en base même si le mail échoue : rien n'est perdu
            console.error("Erreur envoi mail :", err.message);
        }
    }

    res.json({ ok: true });
});

app.listen(PORT, () => {
    console.log(`✅ Portfolio disponible sur http://localhost:${PORT}`);
});
