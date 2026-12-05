// Menu burger
const menu = document.getElementById("menu");
document.querySelector(".burger").addEventListener("click", () => menu.classList.toggle("ouvert"));
menu.addEventListener("click", () => menu.classList.remove("ouvert"));

// Fait apparaître les blocs quand ils arrivent à l'écran
const observateur = new IntersectionObserver(blocs => blocs.forEach(b => b.isIntersecting && b.target.classList.add("visible")));
document.querySelectorAll(".anim").forEach(bloc => observateur.observe(bloc));

// Formulaire de contact : envoi au serveur (enregistrement en base + mail)
const formulaire = document.getElementById("form-contact");
const statut = document.getElementById("statut-contact");

formulaire.addEventListener("submit", async (e) => {
    e.preventDefault();
    const bouton = formulaire.querySelector("button");
    bouton.disabled = true;
    bouton.textContent = "Envoi en cours...";
    statut.className = "statut";
    statut.textContent = "";

    try {
        const reponse = await fetch("/api/contact", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(Object.fromEntries(new FormData(formulaire))),
        });
        const resultat = await reponse.json();
        if (!resultat.ok) throw new Error(resultat.erreur);

        formulaire.reset();
        statut.classList.add("succes");
        statut.textContent = "Merci ! Votre message a bien été envoyé, je vous réponds rapidement.";
    } catch (err) {
        statut.classList.add("erreur");
        statut.textContent = err.message && !err.message.includes("JSON")
            ? err.message
            : "L'envoi a échoué. Vous pouvez m'écrire directement à yohann.boyerpro@gmail.com.";
    } finally {
        bouton.disabled = false;
        bouton.textContent = "Envoyer le message";
    }
});

// Souligne dans le menu la section en train d'être lue
const liensMenu = document.querySelectorAll("nav a");
const suiviSections = new IntersectionObserver(sections => sections.forEach(s => {
    if (!s.isIntersecting) return;
    liensMenu.forEach(lien => lien.classList.toggle("actif", lien.getAttribute("href") === "#" + s.target.id));
}), { rootMargin: "-50% 0px -50% 0px" });
document.querySelectorAll("section").forEach(section => suiviSections.observe(section));
