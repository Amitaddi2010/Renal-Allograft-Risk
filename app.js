/**
 * RAMRT // PGIMER Renal Allograft Risk Terminal
 * Core Application Logic & 3D Bioluminescent Visualizations
 * Primary Model: ElasticNet Logistic Regression (Tier 3 Multimodal, N = 771)
 */

// Cohort Standardization Parameters (Derived strictly from Tier 3 Multimodal Cohort, N = 771)
const COHORT_STATS = {
    donorAge: { mean: 45.9014, sd: 10.5397 },
    totalMM: { mean: 3.1686, sd: 1.6915 },
    mmA: { mean: 0.9364, sd: 0.6319 },
    mmB: { mean: 1.0233, sd: 0.6107 },
    mmDRB1: { mean: 0.8677, sd: 0.6387 },
    mmDQB1: { mean: 0.8327, sd: 0.4743 },
    mcsT: { mean: 19.9108, sd: 40.7903 },
    mcsB: { mean: 68.8900, sd: 66.7719 },
    totalEplets: { mean: 28.1997, sd: 25.3528 }
};

// ElasticNet Standardized Regression Coefficients (Audited 11-Feature Model, N = 771)
// Intercept is from .intercept_ on fitted ElasticNet (-1.1385)
const COEFFS = {
    intercept: -1.1385,
    donorAge: 0.1789,
    siblingDonor: -0.0949,
    deceasedDonor: -0.2406,
    standardInduction: 0.7060,
    totalMM: -0.5678, // Regularization constraint
    mmA: -0.0157,
    mmB: 0.2220,
    mmDRB1: 0.3716, // Primary Class II risk driver
    mmDQB1: 0.0365,
    mcsT: 0.1205, // Flow crossmatch T-cell shift
    mcsB: 0.0443  // Flow crossmatch B-cell shift
};

// Validated Quintile Boundaries (Derived from out-of-fold predicted probabilities, N = 771)
const QUINTILE_BOUNDS = [0.2044, 0.2514, 0.3028, 0.3771];

const QUINTILE_DATA = {
    1: {
        title: "Quintile 1 — Very Low Risk",
        desc: "Observed Rejection in Cohort: 16.8% (26/155) [95% CI: 11.7%–23.4%]",
        recommendations: [
            "<strong>Induction Therapy:</strong> Standard IL-2RA (basiliximab) induction is appropriate; avoid lymphocyte-depleting agents.",
            "<strong>Maintenance Target:</strong> Standard tacrolimus trough (6–8 ng/mL post month 1). Lowest immunological exposure.",
            "<strong>Corticosteroid Protocol:</strong> Candidate for early steroid withdrawal under institutional guidelines.",
            "<strong>Surveillance Protocol:</strong> Routine clinical follow-up; protocol biopsy optional at 12 months."
        ]
    },
    2: {
        title: "Quintile 2 — Low Risk",
        desc: "Observed Rejection in Cohort: 21.4% (33/154) [95% CI: 15.7%–28.6%]",
        recommendations: [
            "<strong>Induction Therapy:</strong> Standard basiliximab (IL-2RA) induction.",
            "<strong>Maintenance Target:</strong> Target tacrolimus trough 7–9 ng/mL through month 3, stepping down to 6–8 ng/mL thereafter.",
            "<strong>Biopsy Protocol:</strong> Protocol biopsy at 6 or 12 months; prompt biopsy for creatinine rise > 20%.",
            "<strong>Humoral Surveillance:</strong> Semi-annual SAB screening to exclude subclinical antibody development."
        ]
    },
    3: {
        title: "Quintile 3 — Moderate Risk",
        desc: "Observed Rejection in Cohort: 29.2% (45/154) [95% CI: 22.6%–36.8%]",
        recommendations: [
            "<strong>Induction Therapy:</strong> Standard basiliximab induction; consider low-dose rATG if donor age > 55 years.",
            "<strong>Maintenance Target:</strong> Maintain strict tacrolimus trough levels between 8–10 ng/mL through month 3.",
            "<strong>Biopsy Protocol:</strong> Protocol biopsy at month 6; prompt indication biopsy for unexplained graft dysfunction.",
            "<strong>Humoral Surveillance:</strong> Longitudinal Luminex SAB monitoring at 3, 6, and 12 months for de novo DSA emergence."
        ]
    },
    4: {
        title: "Quintile 4 — High Risk",
        desc: "Observed Rejection in Cohort: 37.7% (58/154) [95% CI: 30.4%–45.5%]",
        recommendations: [
            "<strong>Induction Therapy:</strong> Strongly consider T-cell depleting induction (rATG, 3.0–4.5 mg/kg total dose).",
            "<strong>Maintenance Target:</strong> Target tacrolimus trough 8–11 ng/mL with mycophenolate mofetil 1.5–2.0 g/day.",
            "<strong>Corticosteroid Protocol:</strong> Maintain continuous low-dose oral prednisolone (5–7.5 mg/day); avoid rapid taper.",
            "<strong>Surveillance Protocol:</strong> Mandatory protocol biopsies at 3 and 6 months post-transplantation."
        ]
    },
    5: {
        title: "Quintile 5 — Extreme Risk",
        desc: "Observed Rejection in Cohort: 39.6% (61/154) [95% CI: 32.2%–47.5%]",
        recommendations: [
            "<strong>Induction Therapy:</strong> Mandatory intensified T-cell depleting induction with rabbit ATG (4.5–6.0 mg/kg total dose).",
            "<strong>Maintenance Target:</strong> Aggressive triple-drug maintenance with therapeutic drug monitoring to prevent subtherapeutic exposure.",
            "<strong>Intensified Surveillance:</strong> Protocol biopsies at 1, 3, and 6 months; quarterly Luminex SAB antibody monitoring.",
            "<strong>Infection Prophylaxis:</strong> Extended cytomegalovirus (valganciclovir) and Pneumocystis jirovecii prophylaxis for 6 months."
        ]
    }
};

function updateTotalEplets() {
    const ep1 = parseInt(document.getElementById('eplet-class1') ? document.getElementById('eplet-class1').value : 1, 10) || 0;
    const ep2 = parseInt(document.getElementById('eplet-class2') ? document.getElementById('eplet-class2').value : 1, 10) || 0;
    const totalEl = document.getElementById('total-eplets');
    if (totalEl) totalEl.value = ep1 + ep2;
}

// Auto-compute Total HLA Mismatches (A + B + DR) and Extended Total (A + B + DR + DQ)
function updateTotalMM() {
    const mmA = parseInt(document.getElementById('mm-a') ? document.getElementById('mm-a').value : 1, 10) || 0;
    const mmB = parseInt(document.getElementById('mm-b') ? document.getElementById('mm-b').value : 1, 10) || 0;
    const mmDR = parseInt(document.getElementById('mm-drb1') ? document.getElementById('mm-drb1').value : 1, 10) || 0;
    const mmDQ = parseInt(document.getElementById('mm-dqb1') ? document.getElementById('mm-dqb1').value : 1, 10) || 0;

    const totalMM = mmA + mmB + mmDR;
    const totalEl = document.getElementById('total-mm');
    if (totalEl) totalEl.value = totalMM;

    const extTotalEl = document.getElementById('extended-total-mm');
    if (extTotalEl) extTotalEl.value = totalMM + mmDQ;
}

function standardize(val, stat) {
    return (val - stat.mean) / stat.sd;
}

function sigmoid(z) {
    return 1 / (1 + Math.exp(-z));
}

function calculateRisk() {
    // 1. Model Covariates: Demographics & Induction
    const donorAge = parseFloat(document.getElementById('donor-age').value);
    const donorSource = parseInt(document.getElementById('donor-source').value, 10);
    const siblingDonor = parseInt(document.getElementById('sibling-donor').value, 10);
    const standardInduction = parseInt(document.getElementById('standard-induction').value, 10);

    // 2. Model Covariates: HLA Mismatch (Per-Locus & Auto-Computed Total MM)
    const mmA = parseInt(document.getElementById('mm-a') ? document.getElementById('mm-a').value : 1, 10);
    const mmB = parseInt(document.getElementById('mm-b') ? document.getElementById('mm-b').value : 1, 10);
    const mmDRB1 = parseInt(document.getElementById('mm-drb1') ? document.getElementById('mm-drb1').value : 1, 10);
    const mmDQB1 = parseInt(document.getElementById('mm-dqb1') ? document.getElementById('mm-dqb1').value : 1, 10);
    
    // Auto-update total inputs
    updateTotalMM();
    const totalMM = mmA + mmB + mmDRB1;

    // 3. Model Covariates: Flow Crossmatch (T-MCS & B-MCS)
    const mcsT = parseFloat(document.getElementById('mcs-t').value);
    const mcsB = parseFloat(document.getElementById('mcs-b') ? document.getElementById('mcs-b').value : 48);

    // Standardize Continuous Predictors via Exact Cohort (N = 443) Parameters
    const zDonorAge = standardize(donorAge, COHORT_STATS.donorAge);
    const zTotalMM = standardize(totalMM, COHORT_STATS.totalMM);
    const zMMA = standardize(mmA, COHORT_STATS.mmA);
    const zMMB = standardize(mmB, COHORT_STATS.mmB);
    const zMMDRB1 = standardize(mmDRB1, COHORT_STATS.mmDRB1);
    const zMMDQB1 = standardize(mmDQB1, COHORT_STATS.mmDQB1);
    const zMCST = standardize(mcsT, COHORT_STATS.mcsT);
    const zMCSB = standardize(mcsB, COHORT_STATS.mcsB);

    // Linear Predictor: Locked 11-Feature ElasticNet Equation
    let logOdds = COEFFS.intercept;
    logOdds += COEFFS.donorAge * zDonorAge;
    logOdds += (siblingDonor === 1) ? COEFFS.siblingDonor : 0;
    logOdds += (donorSource === 1) ? COEFFS.deceasedDonor : 0;
    logOdds += (standardInduction === 1) ? COEFFS.standardInduction : 0;
    logOdds += COEFFS.totalMM * zTotalMM;
    logOdds += COEFFS.mmA * zMMA;
    logOdds += COEFFS.mmB * zMMB;
    logOdds += COEFFS.mmDRB1 * zMMDRB1;
    logOdds += COEFFS.mmDQB1 * zMMDQB1;
    logOdds += COEFFS.mcsT * zMCST;
    logOdds += COEFFS.mcsB * zMCSB;

    // Unclamped Probability Formulation
    const predProb = sigmoid(logOdds);

    // Contribution of each input to the log-odds (relative to a typical cohort patient)
    renderRiskDrivers([
        { label: 'Donor age', c: COEFFS.donorAge * zDonorAge },
        { label: 'Sibling donor', c: (siblingDonor === 1) ? COEFFS.siblingDonor : 0 },
        { label: 'Deceased donor', c: (donorSource === 1) ? COEFFS.deceasedDonor : 0 },
        { label: 'Standard induction (basiliximab)', c: (standardInduction === 1) ? COEFFS.standardInduction : 0 },
        { label: 'HLA-DRB1 mismatch', c: COEFFS.mmDRB1 * zMMDRB1 },
        { label: 'HLA-A mismatch', c: COEFFS.mmA * zMMA },
        { label: 'HLA-B mismatch', c: COEFFS.mmB * zMMB },
        { label: 'HLA-DQB1 mismatch', c: COEFFS.mmDQB1 * zMMDQB1 },
        { label: 'Total mismatches (A+B+DR)', c: COEFFS.totalMM * zTotalMM },
        { label: 'T-cell crossmatch shift', c: COEFFS.mcsT * zMCST },
        { label: 'B-cell crossmatch shift', c: COEFFS.mcsB * zMCSB }
    ]);
    const percentStr = (predProb * 100).toFixed(1) + "%";

    // Direct Quintile Lookup on Unclamped Calibrated Probability
    let quintile = 1;
    if (predProb <= QUINTILE_BOUNDS[0]) {
        quintile = 1;
    } else if (predProb <= QUINTILE_BOUNDS[1]) {
        quintile = 2;
    } else if (predProb <= QUINTILE_BOUNDS[2]) {
        quintile = 3;
    } else if (predProb <= QUINTILE_BOUNDS[3]) {
        quintile = 4;
    } else {
        quintile = 5;
    }

    const qInfo = QUINTILE_DATA[quintile];

    // Update Result Hero Display
    document.getElementById('risk-percent').textContent = percentStr;
    const sumRisk = document.getElementById('sum-risk');
    if (sumRisk) sumRisk.innerHTML = percentStr + '<small>' + qInfo.title.split('—')[0].trim() + '</small>';
    document.getElementById('quintile-title').textContent = qInfo.title;
    document.getElementById('quintile-subtext').textContent = qInfo.desc;

    // Update Table Highlighting
    for (let i = 1; i <= 5; i++) {
        const row = document.getElementById(`row-q${i}`);
        if (i === quintile) {
            row.className = "active-stratum";
            const firstCell = row.cells[0];
            if (!firstCell.querySelector('.active-pill')) {
                firstCell.innerHTML = `<span class="active-pill"></span><strong>${firstCell.textContent.trim()}</strong>`;
            }
        } else {
            row.className = "";
            const firstCell = row.cells[0];
            const pill = firstCell.querySelector('.active-pill');
            if (pill) {
                firstCell.innerHTML = `<span class="stratum-bullet"></span>${firstCell.textContent.trim()}`;
            }
        }
    }

    // Update Protocol Items (integrating Eplet Advisory)
    const ep1 = parseInt(document.getElementById('eplet-class1') ? document.getElementById('eplet-class1').value : 1, 10) || 0;
    const ep2 = parseInt(document.getElementById('eplet-class2') ? document.getElementById('eplet-class2').value : 1, 10) || 0;
    const totalEplets = ep1 + ep2;
    const dominantEpletEl = document.getElementById('dominant-eplet');
    const dominantEplet = dominantEpletEl ? parseInt(dominantEpletEl.value, 10) : 0;

    const protocolList = document.getElementById('protocol-items');
    const recommendations = [...qInfo.recommendations];
    if (totalEplets >= 8 || dominantEplet > 0) {
        const targetDesc = dominantEplet === 1 ? 'Class I (163LG/65GK)' : (dominantEplet === 2 ? 'Class II (130Q/86G2)' : (dominantEplet === 3 ? 'Dual Class (163LG + 130Q)' : 'Elevated Molecular Load'));
        recommendations.push(`<strong>Molecular Eplet Advisory (Objective 3):</strong> ${totalEplets} total eplet mismatches with ${targetDesc} specificity. <em>Clinical Context:</em> In the audited PGIMER cohort, numerical eplet burden alone does not predict acute cellular rejection (AUC = 0.501, Objective 3 locked result), but guides longitudinal Luminex single-antigen bead (SAB) surveillance at 3, 6, and 12 months to detect de novo anti-eplet DSA development.`);
    }
    protocolList.innerHTML = recommendations.map(item => `<li>${item}</li>`).join('');
    if (window.UX && typeof UX.afterRisk === 'function') UX.afterRisk();
    if (window.Motion && typeof Motion.updateSvgGauge === 'function') Motion.updateSvgGauge('dashboard-risk-gauge', predProb, quintile);
}


function resetDefaults() {
    document.getElementById('donor-age').value = 46;
    document.getElementById('donor-source').value = "0";
    document.getElementById('sibling-donor').value = "0";
    document.getElementById('standard-induction').value = "1";

    if (document.getElementById('mm-a')) document.getElementById('mm-a').value = "1";
    if (document.getElementById('mm-b')) document.getElementById('mm-b').value = "1";
    if (document.getElementById('mm-drb1')) document.getElementById('mm-drb1').value = "1";
    if (document.getElementById('mm-dqb1')) document.getElementById('mm-dqb1').value = "1";
    updateTotalMM();

    document.getElementById('mcs-t').value = 12;

    if (document.getElementById('mcs-b')) document.getElementById('mcs-b').value = 48;
    if (document.getElementById('recipient-age')) document.getElementById('recipient-age').value = 38;
    if (document.getElementById('pre-creat')) document.getElementById('pre-creat').value = 7.5;
    if (document.getElementById('gender')) document.getElementById('gender').value = "1";
    if (document.getElementById('eplet-class1')) document.getElementById('eplet-class1').value = 1;
    if (document.getElementById('eplet-class2')) document.getElementById('eplet-class2').value = 1;
    if (document.getElementById('dominant-eplet')) document.getElementById('dominant-eplet').value = "0";
    updateTotalEplets();

    calculateRisk();
}

/* ==========================================================================
   RESPONSIVE HAMBURGER NAVIGATION CONTROLLER
   ========================================================================== */
function toggleNav() {
    const navLinks = document.getElementById('nav-links');
    const hamburger = document.getElementById('hamburger-btn');
    const overlay = document.getElementById('nav-overlay');
    
    if (navLinks && hamburger) {
        const isOpen = navLinks.classList.toggle('open');
        hamburger.classList.toggle('active', isOpen);
        if (overlay) {
            if (isOpen) {
                overlay.style.display = 'block';
                requestAnimationFrame(() => overlay.classList.add('visible'));
            } else {
                overlay.classList.remove('visible');
                setTimeout(() => { overlay.style.display = 'none'; }, 300);
            }
        }
        // Prevent body scroll when drawer is open
        document.body.style.overflow = isOpen ? 'hidden' : '';
    }
}

function closeNav() {
    const navLinks = document.getElementById('nav-links');
    const hamburger = document.getElementById('hamburger-btn');
    const overlay = document.getElementById('nav-overlay');
    
    if (navLinks) navLinks.classList.remove('open');
    if (hamburger) hamburger.classList.remove('active');
    if (overlay) {
        overlay.classList.remove('visible');
        setTimeout(() => { overlay.style.display = 'none'; }, 300);
    }
    document.body.style.overflow = '';
}

// Close drawer on window resize past mobile breakpoint
window.addEventListener('resize', () => {
    if (window.innerWidth > 860) {
        closeNav();
    }
});

/* ==========================================================================
   RAMRT 3D BIOLUMINESCENT PARTICLE SPHERE VISUAL
   Teal-cyan and lavender-pink particles orbiting in 3D space
   ========================================================================== */
function initParticleSphere() {
    const canvas = document.getElementById('particle-canvas');
    if (!canvas) return;
    if (window.__ramrtStopAnim) return;          // reduced-motion preference (see ux.js)
    if (getComputedStyle(canvas).display === 'none') return;   // hidden by the dashboard themes: the DNA scenes replace it
    window.__ramrtAnimRunning = true;
    const ctx = canvas.getContext('2d');

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    window.addEventListener('resize', () => {
        width = canvas.width = window.innerWidth;
        height = canvas.height = window.innerHeight;
    });

    // Reduce particles on mobile for performance
    const isMobile = window.innerWidth < 640;
    const numParticles = isMobile ? 300 : 650;
    const radius = Math.min(width, height) * (isMobile ? 0.32 : 0.38);
    const particles = [];

    // Distribute particles across sphere surface via Fibonacci lattice
    const goldenRatio = (1 + Math.sqrt(5)) / 2;
    for (let i = 0; i < numParticles; i++) {
        const theta = 2 * Math.PI * i / goldenRatio;
        const phi = Math.acos(1 - 2 * (i + 0.5) / numParticles);
        particles.push({
            x: radius * Math.cos(theta) * Math.sin(phi),
            y: radius * Math.sin(theta) * Math.sin(phi),
            z: radius * Math.cos(phi),
            baseRadius: 1 + Math.random() * 1.5,
            isPink: Math.random() > 0.85 // 15% lavender-pink particles
        });
    }

    let angleX = 0.001;
    let angleY = 0.002;

    function render() {
        ctx.clearRect(0, 0, width, height);
        if (window.__ramrtStopAnim) { window.__ramrtAnimRunning = false; return; }   // stop when motion is switched off

        // Center orb — shift towards right on desktop, center on mobile
        const centerX = width < 640 ? width * 0.5 : width * 0.65;
        const centerY = height * 0.42;

        const cosX = Math.cos(angleX);
        const sinX = Math.sin(angleX);
        const cosY = Math.cos(angleY);
        const sinY = Math.sin(angleY);

        for (let i = 0; i < particles.length; i++) {
            const p = particles[i];

            // 3D Rotations
            const y1 = p.y * cosX - p.z * sinX;
            const z1 = p.z * cosX + p.y * sinX;

            const x2 = p.x * cosY + z1 * sinY;
            const z2 = z1 * cosY - p.x * sinY;

            p.x = x2;
            p.y = y1;
            p.z = z2;

            // Perspective Projection
            const fov = 400;
            const scale = fov / (fov + z2);
            const x2d = centerX + x2 * scale;
            const y2d = centerY + y1 * scale;

            // Opacity based on depth (water immersion)
            const alpha = Math.max(0.08, Math.min(0.8, (z2 + radius) / (2 * radius)));

            ctx.beginPath();
            ctx.arc(x2d, y2d, p.baseRadius * scale, 0, Math.PI * 2);

            if (p.isPink) {
                // Lavender Phosphor
                ctx.fillStyle = `rgba(253, 233, 255, ${alpha * 0.9})`;
            } else {
                // Teal-Cyan
                ctx.fillStyle = `rgba(203, 255, 252, ${alpha * 0.75})`;
            }
            ctx.fill();
        }

        requestAnimationFrame(render);
    }

    render();
}

/* ==========================================================================
   RAMRT GEOMETRIC MOLECULAR DIAGRAM (Right Column Illustration)
   White/silver circles and thin connector lines forming abstract topology
   ========================================================================== */
function initMolecularDiagram() {
    const canvas = document.getElementById('molecule-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width || 450;
    canvas.height = 260;

    const w = canvas.width;
    const h = canvas.height;

    // Fixed geometric topology points representing the immunogenetic axes
    const nodes = [
        { x: w * 0.20, y: h * 0.45, r: 8, label: "PD-L1", color: "#edfffe" },
        { x: w * 0.40, y: h * 0.25, r: 12, label: "FCXM", color: "#ffffff" },
        { x: w * 0.45, y: h * 0.70, r: 10, label: "DRB1", color: "#edfffe" },
        { x: w * 0.65, y: h * 0.35, r: 16, label: "SENESCENCE", color: "#fde9ff" }, // Lavender pink anchor
        { x: w * 0.80, y: h * 0.65, r: 9, label: "EPLET", color: "#ffffff" },
        { x: w * 0.85, y: h * 0.20, r: 6, label: "TCR", color: "#bbc7c6" },
        { x: w * 0.15, y: h * 0.75, r: 5, label: "CTLA4", color: "#bbc7c6" }
    ];

    const edges = [
        [0, 1], [0, 2], [1, 2], [1, 3], [2, 3], [3, 4], [3, 5], [2, 6], [0, 6]
    ];

    ctx.clearRect(0, 0, w, h);

    // Draw Edges (Thin silver connector lines)
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
    edges.forEach(([i, j]) => {
        ctx.beginPath();
        ctx.moveTo(nodes[i].x, nodes[i].y);
        ctx.lineTo(nodes[j].x, nodes[j].y);
        ctx.stroke();
    });

    // Draw Nodes (Flat circles with no fills, just clean outlines and solid cores)
    nodes.forEach(node => {
        // Outer ring
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.r + 4, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
        ctx.lineWidth = 1;
        ctx.stroke();

        // Node center
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.r, 0, Math.PI * 2);
        ctx.fillStyle = node.color;
        ctx.fill();

        // Uppercase tracked label
        ctx.font = "10px 'DM Sans', sans-serif";
        ctx.fillStyle = "#bbc7c6";
        ctx.letterSpacing = "1.5px";
        ctx.textAlign = "center";
        ctx.fillText(node.label, node.x, node.y + node.r + 16);
    });
}

/* ==========================================================================
   VIEW SWITCHING & NAVIGATION CONTROLLER (Landing Page <-> Calculator Dashboard)
   ========================================================================== */
// 3D DNA helix: full hero on the landing page, faint ambient behind the dashboard
let __dnaHero = null, __dnaAmbient = null;
let __dnaView = 'landing';
function updateDnaScenes(viewName) {
    if (!window.DNA) return;
    __dnaView = viewName;
    const heroCanvas = document.getElementById('dna-canvas');
    const ambient = document.getElementById('dna-ambient');
    const tone = (window.UX && UX.currentTheme) ? UX.currentTheme() : 'abyss';
    if (viewName === 'landing') {
        if (__dnaAmbient) { __dnaAmbient.stop(); __dnaAmbient = null; }
        if (heroCanvas && !__dnaHero) __dnaHero = DNA.start(heroCanvas, { ambient: false, tone: tone });
    } else {
        if (__dnaHero) { __dnaHero.stop(); __dnaHero = null; }
        if (ambient && !__dnaAmbient) __dnaAmbient = DNA.start(ambient, { ambient: true, speed: 0.35, tone: tone });
    }
}
// restart the scenes after a theme or motion change (palette and reduced-motion state are read at start)
window.refreshDnaScenes = function () {
    if (__dnaHero) { __dnaHero.stop(); __dnaHero = null; }
    if (__dnaAmbient) { __dnaAmbient.stop(); __dnaAmbient = null; }
    updateDnaScenes(__dnaView);
};

function switchView(viewName) {
    const landingView = document.getElementById('landing-view');
    const calcView = document.getElementById('calculator-view');
    document.body.classList.toggle('is-landing', viewName !== 'calculator');
    setTimeout(function () { updateDnaScenes(viewName === 'calculator' ? 'calculator' : 'landing'); }, 0);
    const navLanding = document.getElementById('nav-btn-landing');
    const navCalc = document.getElementById('nav-btn-calc');
    const navLaunchBtn = document.getElementById('nav-launch-btn');

    if (viewName === 'calculator') {
        landingView.classList.remove('active-view');
        calcView.classList.add('active-view');

        if (navLanding) navLanding.classList.remove('active');
        if (navCalc) navCalc.classList.add('active');
        if (navLaunchBtn) {
            navLaunchBtn.innerHTML = '<span>← Overview</span><span>↗</span>';
            navLaunchBtn.onclick = () => switchView('landing');
            navLaunchBtn.style.display = 'inline-flex';
        }

        if (!/^#(dashboard|home|hla|risk|scores|external)/.test(window.location.hash)) window.location.hash = 'dashboard';
        calculateRisk();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
        calcView.classList.remove('active-view');
        landingView.classList.add('active-view');

        if (navCalc) navCalc.classList.remove('active');
        if (navLanding) navLanding.classList.add('active');
        if (navLaunchBtn) {
            navLaunchBtn.innerHTML = '<span>Open calculator</span><span>↗</span>';
            navLaunchBtn.onclick = () => switchView('calculator');
            navLaunchBtn.style.display = 'inline-flex';
        }

        window.location.hash = 'landing';
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }
}

function scrollToSection(sectionId) {
    const landingView = document.getElementById('landing-view');
    if (!landingView.classList.contains('active-view')) {
        switchView('landing');
    }
    setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) {
            el.scrollIntoView({ behavior: 'smooth' });
        }
    }, 100);
}

/* ==========================================================================
   CALCULATOR TAB SWITCHER (HOME, RISK NOMOGRAM, HLA & EPLETS, HED/AAMS/EMS3D)
   ========================================================================== */
function switchCalculatorTab(tabName) {
    if (tabName === 'external') tabName = 'scores';          // old name of the tab (bookmarks)
    const tabNomogram = document.getElementById('calc-tab-nomogram');
    const tabEplet = document.getElementById('calc-tab-eplet');
    const tabScores = document.getElementById('calc-tab-scores');
    const tabBiostat = document.getElementById('calc-tab-biostat');
    const paneNomogram = document.getElementById('pane-nomogram');
    const paneEplet = document.getElementById('pane-eplet');
    const paneScores = document.getElementById('pane-scores');
    const paneBiostat = document.getElementById('pane-biostat');

    const paneHome = document.getElementById('pane-home');
    const tabHome = document.getElementById('calc-tab-home');

    // Deactivate all tabs and hide all panes first
    [tabNomogram, tabEplet, tabScores, tabBiostat, tabHome].forEach(function (b) { if (b) b.classList.remove('active'); });
    [paneNomogram, paneEplet, paneScores, paneBiostat, paneHome].forEach(function (p) { if (p) p.classList.add('hidden-tab'); });

    if (tabName === 'home') {
        if (tabHome) tabHome.classList.add('active');
        if (paneHome) paneHome.classList.remove('hidden-tab');
        if (window.DashboardHome) DashboardHome.render();
        if (window.location.hash !== '#dashboard' && window.location.hash !== '#home') window.location.hash = 'dashboard';
        syncNavActive('home');
        return;
    }
    if (tabName === 'biostat') {
        if (tabBiostat) tabBiostat.classList.add('active');
        if (paneBiostat) paneBiostat.classList.remove('hidden-tab');
        if (window.BiostatUI) BiostatUI.render();
        if (window.location.hash !== '#study') window.location.hash = 'study';
        syncNavActive('biostat');
    } else if (tabName === 'eplet') {
        if (tabEplet) tabEplet.classList.add('active');
        if (paneEplet) paneEplet.classList.remove('hidden-tab');
        if (window.HLAUI) HLAUI.recalculate();
        if (!/^#hla/.test(window.location.hash)) window.location.hash = 'hla';
        syncNavActive('eplet');
    } else if (tabName === 'scores') {
        if (tabScores) tabScores.classList.add('active');
        if (paneScores) paneScores.classList.remove('hidden-tab');
        if (window.HLAScoresUI) HLAScoresUI.onShow();
        if (window.location.hash !== '#scores') window.location.hash = 'scores';
        syncNavActive('scores');
    } else {
        if (tabNomogram) tabNomogram.classList.add('active');
        if (paneNomogram) paneNomogram.classList.remove('hidden-tab');
        calculateRisk();
        if (window.location.hash !== '#risk') window.location.hash = 'risk';
        syncNavActive('nomogram');
    }
    if (window.Motion) Motion.markPane(document.querySelector('.calc-tab-pane:not(.hidden-tab)'));
}

// Sidebar / nav highlighting follows the open calculator tab
function syncNavActive(tab) {
    const map = { 'nav-btn-home': 'home', 'nav-btn-calc': 'nomogram', 'nav-btn-eplet-adv': 'eplet', 'nav-btn-scores': 'scores', 'nav-btn-biostat': 'biostat' };
    Object.keys(map).forEach(function (id) { const b = document.getElementById(id); if (b) b.classList.toggle('active', map[id] === tab); });
    const crumb = document.getElementById('module-crumb');
    if (crumb) crumb.textContent = tab === 'eplet' ? 'HLA & eplets' : (tab === 'nomogram' ? 'Risk calculator' : (tab === 'scores' ? 'HED · AAMS · EMS3D' : (tab === 'biostat' ? 'Living-Donor Study' : 'Home')));
    const landing = document.getElementById('nav-btn-landing');
    if (landing) landing.classList.remove('active');
}

/* ==========================================================================
   RISK DRIVERS PANEL, SAVE / RESTORE ESTIMATES
   ========================================================================== */
function renderRiskDrivers(items) {
    const el = document.getElementById('risk-drivers');
    if (!el) return;
    const descriptions = {
        'Donor age': 'Age relative to cohort mean 46.4 yrs. Older donor age steadily amplifies rejection risk (+0.28/SD).',
        'Sibling donor': 'Full-sibling HLA identity or haplotype sharing imparts strong immunological protection (OR = 0.44).',
        'Deceased donor': 'Deceased vs living donor factor in the locked ElasticNet model.',
        'Standard induction (basiliximab)': 'Standard IL-2RA induction (+0.70 relative to intensified lymphocyte-depleting ATG).',
        'HLA-DRB1 mismatch': 'Primary Class II molecular risk driver; highest per-locus hazard (OR = 2.54).',
        'HLA-A mismatch': 'Class I HLA-A antigen disparity (OR = 1.57).',
        'HLA-B mismatch': 'Class I HLA-B antigen disparity (OR = 1.65).',
        'HLA-DQB1 mismatch': 'Class II HLA-DQB1 antigen disparity (OR = 1.45).',
        'Total mismatches (A+B+DR)': 'Model regularization term counterbalancing per-locus coefficients.',
        'T-cell crossmatch shift': 'Flow cytometry T-cell median channel shift (donor-reactive antibodies, OR = 1.43).',
        'B-cell crossmatch shift': 'Flow cytometry B-cell median channel shift (donor-reactive antibodies, OR = 1.12).'
    };
    const maxAbs = Math.max(0.05, Math.max.apply(null, items.map(function (i) { return Math.abs(i.c); })));
    const sorted = items.slice().sort(function (a, b) { return Math.abs(b.c) - Math.abs(a.c); });
    el.innerHTML = sorted.map(function (i) {
        const up = i.c > 0.0005, down = i.c < -0.0005;
        const w = Math.round(Math.abs(i.c) / maxAbs * 100);
        const desc = descriptions[i.label] || 'Predictor contribution to log-odds.';
        const tagText = up ? 'Risk Elevator' : (down ? 'Protective' : 'Neutral');
        return '<div class="driver-row" title="' + desc + '">' +
            '<div class="driver-label">' + i.label + ' <span class="driver-tag ' + (up ? 'up' : (down ? 'down' : 'flat')) + '">' + tagText + '</span></div>' +
            '<div class="driver-bar"><div class="driver-fill ' + (up ? 'up' : (down ? 'down' : 'flat')) + '" style="width:' + w + '%"></div></div>' +
            '<div class="driver-val ' + (up ? 'up' : (down ? 'down' : 'flat')) + '">' + (up ? '+' : '') + i.c.toFixed(2) + '</div></div>';
    }).join('');
    const hla = items.filter(function (i) { return /HLA|mismatch/i.test(i.label); }).reduce(function (s, i) { return s + i.c; }, 0);
    el.innerHTML += '<div class="driver-net">Net effect of all HLA mismatch terms together: <strong class="' + (hla > 0 ? 'up' : 'down') + '">' + (hla > 0 ? '+' : '') + hla.toFixed(2) + '</strong> log-odds</div>';
}

function readRiskInputs() {
    const v = function (id) { const e = document.getElementById(id); return e ? e.value : null; };
    return { donorAge: v('donor-age'), donorSource: v('donor-source'), siblingDonor: v('sibling-donor'), standardInduction: v('standard-induction'),
             mmA: v('mm-a'), mmB: v('mm-b'), mmDRB1: v('mm-drb1'), mmDQB1: v('mm-dqb1'), mcsT: v('mcs-t'), mcsB: v('mcs-b'),
             epletClass1: v('eplet-class1'), epletClass2: v('eplet-class2'), dominantEplet: v('dominant-eplet'),
             // recorded context: saved and exported, deliberately not model terms
             context: readContext() };
}

/* ---------------- clinical context and DSA -------------------------------
   These are captured for the record and for export. They are NOT fed into the
   locked ElasticNet model: its coefficients were fitted on a fixed feature set,
   and continuous DSA MFI did not discriminate rejection in this cohort
   (Objective 1c, ROC-AUC 0.363 [0.207-0.518]). Scoring them here would invent a
   model that was never validated. */
function readContext() {
    const v = function (id) { const e = document.getElementById(id); return e ? e.value.trim() : ''; };
    return {
        recipientAge: v('ctx-recipient-age'), recipientSex: v('ctx-recipient-sex'),
        recipientBloodGroup: v('ctx-recipient-bg'), donorSex: v('ctx-donor-sex'),
        donorBloodGroup: v('ctx-donor-bg'), dsaPeakMfi: v('ctx-dsa-peak'),
        dsaCount: v('ctx-dsa-count'), dsaClass: v('ctx-dsa-class')
    };
}

// ABO compatibility: which recipient groups can receive from a donor group
const ABO_CAN_RECEIVE = { 'O': ['O'], 'A': ['O', 'A'], 'B': ['O', 'B'], 'AB': ['O', 'A', 'B', 'AB'] };
function aboOf(group) { return String(group || '').replace(/[+-]/g, '').toUpperCase(); }

function updateContext() {
    const c = readContext();
    const abo = document.getElementById('ctx-abo');
    if (abo) {
        const r = aboOf(c.recipientBloodGroup), d = aboOf(c.donorBloodGroup);
        if (!r || !d) abo.value = '';
        else abo.value = (ABO_CAN_RECEIVE[r] || []).indexOf(d) !== -1
            ? 'Compatible (' + d + ' \u2192 ' + r + ')'
            : 'Incompatible (' + d + ' \u2192 ' + r + ') \u2014 ABO-incompatible protocol';
    }
    const box = document.getElementById('ctx-summary');
    if (!box) return;
    const bits = [];
    if (c.recipientAge) bits.push('recipient ' + c.recipientAge + ' y');
    if (c.dsaPeakMfi) {
        const m = parseFloat(c.dsaPeakMfi);
        bits.push('peak DSA MFI ' + c.dsaPeakMfi + (isNaN(m) ? '' : m >= 1000 ? ' (above the usual 1000 threshold)' : ' (below the usual 1000 threshold)'));
    }
    if (c.dsaCount) bits.push(c.dsaCount + ' specificity(ies) at or above 1000');
    if (c.dsaClass && c.dsaClass !== 'none') bits.push('class ' + c.dsaClass + ' DSA');
    else if (c.dsaClass === 'none') bits.push('no DSA detected');
    box.hidden = !bits.length;
    box.innerHTML = bits.length
        ? '<strong>Recorded:</strong> ' + bits.join(' \u00b7 ') + '. <span class="ux-muted">Not included in the predicted risk above.</span>'
        : '';
}
function saveEstimate() {
    if (!window.DashboardHome) return;
    calculateRisk();
    DashboardHome.addRisk({ ts: Date.now(), inputs: readRiskInputs(), risk: document.getElementById('risk-percent').textContent, band: document.getElementById('quintile-title').textContent });
    const f = document.getElementById('risk-flash');
    if (f) { f.textContent = 'Estimate saved to the dashboard (this browser only)'; f.classList.add('visible'); setTimeout(function () { f.classList.remove('visible'); }, 2600); }
}
function restoreEstimate(entry) {
    const set = function (id, val) { const e = document.getElementById(id); if (e && val !== null && val !== undefined) e.value = val; };
    const i = entry.inputs || {};
    set('donor-age', i.donorAge); set('donor-source', i.donorSource); set('sibling-donor', i.siblingDonor); set('standard-induction', i.standardInduction);
    set('mm-a', i.mmA); set('mm-b', i.mmB); set('mm-drb1', i.mmDRB1); set('mm-dqb1', i.mmDQB1); set('mcs-t', i.mcsT); set('mcs-b', i.mcsB);
    const c = i.context || {};
    set('ctx-recipient-age', c.recipientAge); set('ctx-recipient-sex', c.recipientSex);
    set('ctx-recipient-bg', c.recipientBloodGroup); set('ctx-donor-sex', c.donorSex);
    set('ctx-donor-bg', c.donorBloodGroup); set('ctx-dsa-peak', c.dsaPeakMfi);
    set('ctx-dsa-count', c.dsaCount); set('ctx-dsa-class', c.dsaClass);
    if (typeof updateContext === 'function') updateContext();
    set('eplet-class1', i.epletClass1); set('eplet-class2', i.epletClass2); set('dominant-eplet', i.dominantEplet);
    updateTotalMM(); updateTotalEplets(); calculateRisk();
}

function updateAdvisoryEplets() {
    const epABC = parseInt(document.getElementById('adv-eplet-abc') ? document.getElementById('adv-eplet-abc').value : 0, 10) || 0;
    const epDR = parseInt(document.getElementById('adv-eplet-dr') ? document.getElementById('adv-eplet-dr').value : 0, 10) || 0;
    const epDQ = parseInt(document.getElementById('adv-eplet-dq') ? document.getElementById('adv-eplet-dq').value : 0, 10) || 0;
    const totalAdv = epABC + epDR + epDQ;

    const totalEl = document.getElementById('adv-eplet-total');
    if (totalEl) totalEl.value = totalAdv;

    // Check specific dominant targets (163LG, 65GK, 130Q, 86G2)
    const t163LG = document.getElementById('target-163lg') ? document.getElementById('target-163lg').checked : false;
    const t65GK = document.getElementById('target-65gk') ? document.getElementById('target-65gk').checked : false;
    const t130Q = document.getElementById('target-130q') ? document.getElementById('target-130q').checked : false;
    const t86G2 = document.getElementById('target-86g2') ? document.getElementById('target-86g2').checked : false;

    const matchedList = [];
    if (t163LG) matchedList.push('163LG (Class I Dominant)');
    if (t65GK) matchedList.push('65GK (Class I High-Frequency)');
    if (t130Q) matchedList.push('130Q (Class II Dominant)');
    if (t86G2) matchedList.push('86G2 (Class II High-Frequency)');

    const targetsContainer = document.getElementById('adv-matched-targets');
    if (targetsContainer) {
        if (matchedList.length > 0) {
            targetsContainer.innerHTML = matchedList.map(t => `<span class="eplet-tag-pill eplet-tag-matched">✓ ${t}</span>`).join(' ');
        } else {
            targetsContainer.innerHTML = '<span class="eplet-tag-pill eplet-tag-unmatched">No dominant clinical targets selected</span>';
        }
    }

    const summaryText = document.getElementById('adv-eplet-summary-text');
    if (summaryText) {
        let text = `<strong>Cataloged Molecular Burden:</strong> ${totalAdv} total immunogenic eplet mismatches (${epABC} ABC, ${epDR} DR, ${epDQ} DQ). `;
        if (matchedList.length > 0) {
            text += `Includes high-frequency clinical targets: <strong>${matchedList.join(', ')}</strong>. Recommend tailored post-transplant Luminex single-antigen bead (SAB) monitoring at 3, 6, and 12 months for donor-specific anti-eplet antibody emergence.`;
        } else {
            text += `Standard institutional post-transplant surveillance protocol applies.`;
        }
        summaryText.innerHTML = text;
    }
}

// Deep links: #landing, #dashboard, #risk, #hla, #hla-example, #hla-grid-example, #hla-3d-example, #hla-batch, #hla-batch-example,
// #scores, #scores-example (#external is the tab's old name)
function routeFromHash() {
    const h = window.location.hash;
    if (h === '#hla' || h === '#hla-example' || h === '#hla-grid-example' || h === '#hla-3d-example' || h === '#hla-batch' || h === '#hla-batch-example') {
        switchView('calculator');
        switchCalculatorTab('eplet');
        if (h !== '#hla' && h !== '#hla-batch' && h !== '#hla-batch-example' && window.HLAUI) HLAUI.loadExample();
        if (h === '#hla-grid-example' && window.HLAUI) HLAUI.setMode('grid');
        if ((h === '#hla-batch' || h === '#hla-batch-example') && window.HLAUI) {
            HLAUI.setMode('batch');
            if (h === '#hla-batch-example') HLAUI.loadBatchExample();
        }
        if (h === '#hla-3d-example' && window.HLA3D) setTimeout(function () { HLA3D.showFirstWithMismatches(); }, 50);
    } else if (h === '#risk') {
        switchView('calculator');
        switchCalculatorTab('nomogram');
    } else if (h === '#scores' || h === '#scores-example' || h === '#external') {
        switchView('calculator');
        switchCalculatorTab('scores');
        if (h === '#scores-example' && window.HLAScoresUI) HLAScoresUI.loadExample();
    } else if (h === '#dashboard' || h === '#home') {
        switchView('calculator');
        switchCalculatorTab('home');
    } else {
        switchView('landing');
    }
}

// Handle browser back/forward buttons
window.addEventListener('hashchange', () => {
    routeFromHash();
});

// Initialize on DOM Ready
document.addEventListener('DOMContentLoaded', () => {
    updateTotalEplets();
    calculateRisk();
    initParticleSphere();
    initMolecularDiagram();

    // Check initial route
    routeFromHash();
});

