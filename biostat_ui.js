/**
 * biostat_ui.js
 * Renders the "4 · Living-Donor Study (N=1,713)" tab in RAMRT using window.BIOSTAT_DATA.
 */
(function () {
    'use strict';

    function esc(v) {
        if (v === null || v === undefined) return '';
        return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    function renderTable(rows, cols) {
        if (!rows || !rows.length) return '<p class="ux-muted">No rows available.</p>';
        const headers = cols || Object.keys(rows[0]);
        let html = '<div style="overflow-x:auto;"><table class="risk-table" style="width:100%;font-size:12px;"><thead><tr>';
        headers.forEach(function (h) { html += '<th>' + esc(h.replace(/_/g, ' ')) + '</th>'; });
        html += '</tr></thead><tbody>';
        rows.forEach(function (r) {
            html += '<tr>';
            headers.forEach(function (h) { html += '<td>' + esc(r[h]) + '</td>'; });
            html += '</tr>';
        });
        html += '</tbody></table></div>';
        return html;
    }

    function updatePointCalculator() {
        const male = document.getElementById('bs-male')?.checked ? 8 : 0;
        const noAtg = document.getElementById('bs-no-atg')?.checked ? 7 : 0;
        const fcxm = document.getElementById('bs-fcxm')?.checked ? 6 : 0;
        const young = document.getElementById('bs-young')?.checked ? 2 : 0;
        const oldDon = document.getElementById('bs-old-don')?.checked ? 1 : 0;
        const ep2 = document.getElementById('bs-ep2')?.checked ? 1 : 0;
        const total = male + noAtg + fcxm + young + oldDon + ep2;

        let tier = 'Low Risk (0–9 pts)';
        let statsTxt = 'Observed Rejection: 14.2% (83/585) · ABMR: 4.1% · Graft Loss: 1.9%';
        let badgeColor = '#10b981';
        if (total >= 17) {
            tier = 'High Risk (17–25 pts)';
            statsTxt = 'Observed Rejection: 32.6% (157/482) · ABMR: 9.3% · Graft Loss: 7.5%';
            badgeColor = '#ef4444';
        } else if (total >= 10) {
            tier = 'Intermediate Risk (10–16 pts)';
            statsTxt = 'Observed Rejection: 19.1% (121/632) · ABMR: 6.3% · Graft Loss: 4.7%';
            badgeColor = '#f59e0b';
        }
        const outEl = document.getElementById('bs-point-result');
        if (outEl) {
            outEl.innerHTML =
                '<div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;">' +
                '<div style="font-size:28px;font-weight:700;color:' + badgeColor + ';">' + total + ' / 25 pts</div>' +
                '<div><div style="font-weight:600;font-size:15px;">' + tier + '</div>' +
                '<div class="ux-muted" style="font-size:12px;">' + statsTxt + '</div></div></div>';
        }
    }

    function switchBiostatSubtab(name) {
        document.querySelectorAll('.bs-sub-btn').forEach(function (b) {
            b.classList.toggle('active', b.getAttribute('data-sub') === name);
        });
        document.querySelectorAll('.bs-sub-pane').forEach(function (p) {
            p.style.display = (p.id === 'bs-pane-' + name) ? 'block' : 'none';
        });
    }

    function render() {
        const root = document.getElementById('biostat-root');
        if (!root || !window.BIOSTAT_DATA) return;
        const D = window.BIOSTAT_DATA;

        root.innerHTML =
            '<div class="card" style="padding:18px;margin-bottom:16px;">' +
            '  <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">' +
            '    <div><h2 style="margin:0 0 4px 0;">PGIMER Living-Donor Kidney Transplant Study (N = 1,713)</h2>' +
            '    <p class="ux-muted" style="margin:0;font-size:13px;">507 deceased-donor transplants excluded · Non-circular outcome definitions (Steroid pulse = TCMR; ATG/PP = ABMR; Induction ATG analysed separately).</p></div>' +
            '  </div>' +
            '  <div class="calc-tab-bar" style="margin-top:14px;">' +
            '    <button type="button" class="calc-tab-btn bs-sub-btn active" data-sub="cohort" onclick="BiostatUI.sub(\'cohort\')">1 · Cohort &amp; Baseline</button>' +
            '    <button type="button" class="calc-tab-btn bs-sub-btn" data-sub="dsea" onclick="BiostatUI.sub(\'dsea\')">2 · DSEA &amp; Drugs</button>' +
            '    <button type="button" class="calc-tab-btn bs-sub-btn" data-sub="hlamol" onclick="BiostatUI.sub(\'hlamol\')">3 · HLA &amp; MolMM</button>' +
            '    <button type="button" class="calc-tab-btn bs-sub-btn" data-sub="score" onclick="BiostatUI.sub(\'score\')">4 · Composite Point Score</button>' +
            '    <button type="button" class="calc-tab-btn bs-sub-btn" data-sub="figs" onclick="BiostatUI.sub(\'figs\')">5 · Figures &amp; Limitations</button>' +
            '  </div>' +
            '</div>' +

            '<div id="bs-pane-cohort" class="bs-sub-pane card" style="padding:18px;">' +
            '  <h3>Outcome Definitions (Non-Circular)</h3>' +
            '  <ul style="font-size:13px;line-height:1.55;">' +
            '    <li><strong>Treated Rejection (n = 361):</strong> ABMR (n = 109, ATG/PP/IVIG or biopsy ABMR/Mixed), TCMR (n = 206, steroid pulse or biopsy TCMR), Other (n = 46).</li>' +
            '    <li><strong>Non-Circularity Rule:</strong> Rejection-treatment ATG is never used as a predictor of ABMR; <strong>Induction ATG</strong> (n = 939) is analysed as a pre-transplant predictor/modifier.</li>' +
            '    <li><strong>Graft Dysfunction (n = 315):</strong> Dysfunction at last visit or creatinine rise &ge; 25% (Last Cr &ge; 1.5 mg/dL) without rejection or CNI toxicity.</li>' +
            '    <li><strong>CNI Toxicity (n = 43):</strong> Biopsy-proven or clinical CNI toxicity without rejection. <strong>Non-Rejector (n = 994):</strong> Stable.</li>' +
            '  </ul>' +
            '  <h3>Table 1 · Baseline Characteristics by Outcome Group</h3>' +
            renderTable(D.table1) +
            '</div>' +

            '<div id="bs-pane-dsea" class="bs-sub-pane card" style="padding:18px;display:none;">' +
            '  <h3>Donor-Specific Eplet Antibodies (DSEA, n = 218 HLA + SAB Pairs)</h3>' +
            '  <p class="ux-muted" style="font-size:13px;">True DSA/DSEA: <strong>122 (56.0%)</strong> · Non-DSA Reactivity Only: <strong>50 (22.9%)</strong> · Negative: <strong>46 (21.1%)</strong></p>' +
            renderTable(D.dsea_agreement) +
            '  <h3 style="margin-top:16px;">Induction ATG vs Non-ATG (N = 1,713)</h3>' +
            renderTable(D.induction_atg) +
            '  <h3 style="margin-top:16px;">Rejection Therapy Response (Treated Rejectors, n = 361)</h3>' +
            renderTable(D.rejection_therapy) +
            '  <h3 style="margin-top:16px;">CNI Trough Levels &amp; Toxicity</h3>' +
            renderTable(D.cni_trough) +
            '</div>' +

            '<div id="bs-pane-hlamol" class="bs-sub-pane card" style="padding:18px;display:none;">' +
            '  <h3>Top Mismatched Donor HLA Antigens (Treated Rejection, n = 884 Typed Pairs)</h3>' +
            renderTable(D.hla_top5_rej) +
            '  <h3 style="margin-top:16px;">Molecular Mismatch Performance &amp; DeLong Comparison</h3>' +
            renderTable(D.molmm_rej) +
            '  <h3 style="margin-top:16px;">Typing Strategy Comparison</h3>' +
            renderTable(D.typing_strategies) +
            '</div>' +

            '<div id="bs-pane-score" class="bs-sub-pane card" style="padding:18px;display:none;">' +
            '  <h3>Interactive Living-Donor Composite Point Score (N = 1,699)</h3>' +
            '  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin:12px 0;">' +
            '    <label><input type="checkbox" id="bs-male" onchange="BiostatUI.calc()"> Male Recipient (+8 pts)</label>' +
            '    <label><input type="checkbox" id="bs-no-atg" onchange="BiostatUI.calc()"> No ATG Induction (+7 pts)</label>' +
            '    <label><input type="checkbox" id="bs-fcxm" onchange="BiostatUI.calc()"> Pre-Tx FCXM Positive (+6 pts)</label>' +
            '    <label><input type="checkbox" id="bs-young" onchange="BiostatUI.calc()"> Recipient Age &lt; 35 yrs (+2 pts)</label>' +
            '    <label><input type="checkbox" id="bs-old-don" onchange="BiostatUI.calc()"> Donor Age &ge; 45 yrs (+1 pt)</label>' +
            '    <label><input type="checkbox" id="bs-ep2" onchange="BiostatUI.calc()"> Class II Eplet MM &ge; 19 (+1 pt)</label>' +
            '  </div>' +
            '  <div id="bs-point-result" style="padding:12px;border-radius:8px;background:rgba(255,255,255,0.04);margin-bottom:16px;"></div>' +
            '  <h3>Risk Tier Stratification</h3>' + renderTable(D.tiers) +
            '  <h3 style="margin-top:16px;">1000&times; Bootstrap Validation &amp; Hosmer-Lemeshow</h3>' + renderTable(D.validation) +
            '  <h3 style="margin-top:16px;">Score Comparison vs Antigen &amp; Molecular Mismatch Alone</h3>' + renderTable(D.score_cmp) +
            '  <h3 style="margin-top:16px;">VIF Collinearity Check</h3>' + renderTable(D.vif) +
            '</div>' +

            '<div id="bs-pane-figs" class="bs-sub-pane card" style="padding:18px;display:none;">' +
            '  <h3>Publication Figures</h3>' +
            '  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(360px,1fr));gap:16px;">' +
            '    <div><h4>Figure 1 · Multivariable Forest Plot</h4><img src="images/biostat/fig1_forest_plots.png" style="width:100%;border-radius:6px;" alt="Forest Plot"></div>' +
            '    <div><h4>Figure 2 · ROC Overlays</h4><img src="images/biostat/fig2_roc_overlays.png" style="width:100%;border-radius:6px;" alt="ROC Overlays"></div>' +
            '    <div><h4>Figure 3 · Kaplan-Meier by Risk Tier</h4><img src="images/biostat/fig3_km_by_risk_tier.png" style="width:100%;border-radius:6px;" alt="KM Survival"></div>' +
            '    <div><h4>Figure 4 · DSEA Heatmap</h4><img src="images/biostat/fig4_dsea_heatmap.png" style="width:100%;border-radius:6px;" alt="DSEA Heatmap"></div>' +
            '    <div><h4>Figure 5 · Calibration &amp; Decision-Curve Analysis</h4><img src="images/biostat/fig5_calibration_and_dca.png" style="width:100%;border-radius:6px;" alt="Calibration and DCA"></div>' +
            '  </div>' +
            '  <h3 style="margin-top:18px;">Limitations</h3>' +
            '  <ul style="font-size:13px;line-height:1.55;">' +
            '    <li><strong>Single-centre retrospective design:</strong> PGIMER Chandigarh cohort reflects local induction/maintenance practices.</li>' +
            '    <li><strong>Treatment-defined phenotypes:</strong> Steroid pulse (TCMR) and ATG/PP (ABMR) may misclassify empirical therapy when biopsies are absent.</li>' +
            '    <li><strong>Multiple testing &amp; sparse carriers:</strong> No single HLA antigen or SNP survived FDR correction; antigens with &lt;5 carriers are flagged unstable.</li>' +
            '    <li><strong>Subset sample sizes:</strong> Typed pairs (n = 884), MolMM (n = 618–647), DSEA (n = 218), and SNPs (n = 118) are smaller than the full N = 1,713 cohort.</li>' +
            '    <li><strong>SSO typing resolution:</strong> 1-field SSO typing required prefix matching for eplets; C/DPB1 typing was rare (n = 4).</li>' +
            '  </ul>' +
            '</div>';

        updatePointCalculator();
    }

    window.BiostatUI = {
        render: render,
        sub: switchBiostatSubtab,
        calc: updatePointCalculator
    };
})();
