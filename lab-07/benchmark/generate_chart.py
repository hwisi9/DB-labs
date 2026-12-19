import json
from pathlib import Path
import matplotlib.pyplot as plt
import numpy as np

root = Path(__file__).resolve().parent.parent
results_path = root / "benchmark" / "results.json"
out_path = root / "images" / "benchmark_chart.png"
out_path.parent.mkdir(parents=True, exist_ok=True)

data = json.loads(results_path.read_text(encoding="utf-8"))
scenarios = data["scenarios"]

labels = [s["name"] for s in scenarios]
mongo_vals = [s["mongo"]["avgMs"] for s in scenarios]
pg_vals = [s["pg"]["avgMs"] for s in scenarios]

plt.rcParams["font.family"] = "DejaVu Sans"
fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(14, 6), gridspec_kw={"width_ratios": [1.45, 1]})
fig.patch.set_facecolor("#ffffff")

# Лівий графік: усі 7 сценаріїв (логарифмічна шкала для наочності)
y = np.arange(len(labels))
h = 0.36
bars_m = ax1.barh(y - h / 2, mongo_vals, h, label="MongoDB 9.0.9", color="#0f766e")
bars_p = ax1.barh(y + h / 2, pg_vals, h, label="PostgreSQL 18.7", color="#2563eb")
ax1.set_yticks(y)
ax1.set_yticklabels(labels, fontsize=9.5)
ax1.invert_yaxis()
ax1.set_xscale("log")
ax1.set_xlabel("Середній час виконання, мс (лог. шкала, менше = краще)")
ax1.set_title("Порівняння 7 сценаріїв (усі тести)")
ax1.grid(axis="x", linestyle="--", alpha=0.4)
ax1.legend(loc="lower right")

for b in bars_m:
    w = b.get_width()
    ax1.text(w * 1.12, b.get_y() + b.get_height() / 2, f"{w:.2f}", va="center", fontsize=8, color="#0f766e", fontweight="bold")
for b in bars_p:
    w = b.get_width()
    ax1.text(w * 1.12, b.get_y() + b.get_height() / 2, f"{w:.2f}", va="center", fontsize=8, color="#1d4ed8", fontweight="bold")

# Правий графік: лінійний масштаб (без стрічки з 21.36 мс, щоб чітко показати деталі)
subset = [s for s in scenarios if s["key"] != "feed_page_10"]
s_labels = [s["name"].replace(" ", "\n", 1) for s in subset]
s_m = [s["mongo"]["avgMs"] for s in subset]
s_p = [s["pg"]["avgMs"] for s in subset]
x = np.arange(len(s_labels))
w_bar = 0.36
bm2 = ax2.bar(x - w_bar / 2, s_m, w_bar, label="MongoDB 9.0.9", color="#0f766e")
bp2 = ax2.bar(x + w_bar / 2, s_p, w_bar, label="PostgreSQL 18.7", color="#2563eb")
ax2.set_xticks(x)
ax2.set_xticklabels(s_labels, fontsize=7.8, rotation=20, ha="right")
ax2.set_ylabel("Середній час, мс (лінійна шкала)")
ax2.set_title("Детально (без запиту стрічки)")
ax2.grid(axis="y", linestyle="--", alpha=0.4)
ax2.set_ylim(0, max(max(s_m), max(s_p)) * 1.22)

for b in bm2:
    val = b.get_height()
    ax2.text(b.get_x() + b.get_width() / 2, val + 0.15, f"{val:.2f}", ha="center", va="bottom", fontsize=7, color="#0f766e")
for b in bp2:
    val = b.get_height()
    ax2.text(b.get_x() + b.get_width() / 2, val + 0.15, f"{val:.2f}", ha="center", va="bottom", fontsize=7, color="#1d4ed8")

ds = data["dataset"]
fig.suptitle(
    f"Бенчмарк MongoDB vs PostgreSQL ({ds['posts']} постів, {ds['comments']} коментарів, {ds['users']} користувачів)",
    fontsize=13,
    fontweight="bold"
)
plt.tight_layout(rect=[0, 0, 1, 0.94])
fig.savefig(out_path, dpi=150)
print(f"Графік збережено: {out_path}")
