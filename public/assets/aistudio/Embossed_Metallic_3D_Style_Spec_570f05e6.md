# Embossed Metallic 3D — Design System & AI Studio Spec

Use this document as a reference file or paste sections directly into **Google AI Studio System Instructions** to apply the **Embossed Metallic 3D** aesthetic across your website UI and future logo/asset generations.

---

## 1. AI Studio System Prompt (For Image / Logo Generation)
Copy and paste this prompt block into AI Studio when generating matching icons, badges, or branding assets:

> **Style Directive (`@embossed_metallic_3d`):**
> Render the subject as a high-contrast, heavy 3D embossed metallic emblem isolated on a clean, solid background (or transparent alpha channel). Use precision-machined chamfered bevels, multi-layered depth, and sharp geometric edges.
> - **Primary Surfaces:** Glossy anodized cobalt-blue chrome (`#1565C0` to `#00B0FF`) with mirror-like vertical studio reflections.
> - **Framing & Trim:** Brushed silver-steel (`#8E9BAE`) featuring subtle micro-scratches and machined metallic grain.
> - **Recessed Base:** Matte deep gunmetal (`#232931`) and obsidian shadow cavities (`#11151C`) to maximize depth.
> - **Lighting & Accents:** Crisp overhead studio rim lighting, sharp white specular star-glints on peak corners, and recessed neon-cyan LED accent channels (`#00E5FF`) casting soft bounce light onto adjacent metal bevels.

---

## 2. Color Palette & Hex Tokens

| Role | Name | Hex | RGB | Usage |
| :--- | :--- | :--- | :--- | :--- |
| **Primary Brand** | Anodized Cobalt | `#1565C0` | `rgb(21, 101, 192)` | Primary buttons, core logo chrome, active states |
| **Primary Highlight** | Specular Azure | `#4FC3F7` | `rgb(79, 195, 247)` | Top bevel highlights, metallic gradient peaks |
| **Accent Glow** | Electric Cyan | `#00E5FF` | `rgb(0, 229, 255)` | Neon trim, glowing borders, hover shadows, badges |
| **Metallic Neutral** | Brushed Steel | `#8E9BAE` | `rgb(142, 155, 174)` | Card borders, secondary typography, metallic frames |
| **Surface Base** | Deep Gunmetal | `#232931` | `rgb(35, 41, 49)` | Card backgrounds, recessed panels, navbars |
| **Background Dark** | Obsidian Core | `#0D1117` | `rgb(13, 17, 23)` | Main page background to make metallic elements pop |
| **Specular Peak** | Glint White | `#F4FAFF` | `rgb(244, 250, 255)` | Crisp 1px top-edge rim highlights and primary headings |

---

## 3. Website UI & CSS Implementation Tokens
Drop these CSS variables and utility classes into your website project (or instruct AI Studio to use them when updating your frontend code) to match the 3D embossed logo:

```css
:root {
  /* Core Colors */
  --bg-obsidian: #0D1117;
  --surface-gunmetal: #232931;
  --metal-steel: #8E9BAE;
  --metal-steel-light: #CFD8DC;
  --chrome-cobalt: #1565C0;
  --chrome-azure: #29B6F6;
  --neon-cyan: #00E5FF;
  --text-primary: #F4FAFF;
  --text-muted: #94A3B8;

  /* 3D Metallic Gradients */
  --gradient-anodized-blue: linear-gradient(
    180deg,
    #80D8FF 0%,
    #0288D1 35%,
    #0D47A1 55%,
    #29B6F6 100%
  );

  --gradient-brushed-steel: linear-gradient(
    145deg,
    #CFD8DC 0%,
    #78909C 48%,
    #455A64 52%,
    #90A4AE 100%
  );

  --gradient-gunmetal-panel: linear-gradient(
    160deg,
    #2C3440 0%,
    #1A1F26 100%
  );

  /* Embossed & Neon Shadows */
  --shadow-embossed-panel: 
    inset 0 1px 1px rgba(255, 255, 255, 0.25),
    inset 0 -2px 4px rgba(0, 0, 0, 0.7),
    0 10px 25px rgba(0, 0, 0, 0.65);

  --glow-neon-cyan: 
    0 0 8px rgba(0, 229, 255, 0.6),
    0 0 20px rgba(0, 229, 255, 0.25);
}

/* Example: 3D Embossed Metallic Card */
.card-metallic {
  background: var(--gradient-gunmetal-panel);
  border: 1px solid rgba(142, 155, 174, 0.35);
  border-radius: 12px;
  box-shadow: var(--shadow-embossed-panel);
  position: relative;
  overflow: hidden;
}

/* Top Rim-Light Accent Line */
.card-metallic::before {
  content: "";
  position: absolute;
  top: 0;
  left: 10%;
  right: 10%;
  height: 2px;
  background: linear-gradient(90deg, transparent, var(--neon-cyan), transparent);
  box-shadow: var(--glow-neon-cyan);
}

/* Example: Anodized Chrome CTA Button */
.btn-anodized {
  background: var(--gradient-anodized-blue);
  color: var(--text-primary);
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  border: 1px solid #80D8FF;
  border-radius: 8px;
  box-shadow: 
    inset 0 1px 2px rgba(255, 255, 255, 0.8),
    0 4px 15px rgba(0, 229, 255, 0.35);
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}

.btn-anodized:hover {
  transform: translateY(-1px);
  box-shadow: 
    inset 0 1px 3px rgba(255, 255, 255, 0.95),
    0 0 18px rgba(0, 229, 255, 0.75);
}
```

---

## 4. Prompt for AI Studio Website Refactor
When you upload your existing website files and the downloaded 3D logo image into Google AI Studio, give it this instruction:

> *"Update my website's theme, header logo, and UI components using the attached `embossed_metallic_3d_spec.md` design system and logo image. Replace flat cards and buttons with chamfered dark-gunmetal surfaces (`#232931`), brushed-steel borders (`#8E9BAE`), anodized blue chrome CTAs, and subtle neon-cyan (`#00E5FF`) top rim-light accents on an obsidian (`#0D1117`) background. Ensure the new 3D logo sits cleanly in the navbar and hero section with a subtle drop-glow."*