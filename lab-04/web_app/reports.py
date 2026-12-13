import os
import io
from datetime import datetime
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.units import cm
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont


def _register_cyrillic_font():
    """Реєструє шрифт із підтримкою кирилиці (Arial / DejaVuSans)."""
    candidates = [
        ('SteamSans', 'SteamSansBold', r'C:\Windows\Fonts\arial.ttf', r'C:\Windows\Fonts\arialbd.ttf'),
        ('SteamSans', 'SteamSansBold', r'C:\Windows\Fonts\segoeui.ttf', r'C:\Windows\Fonts\segoeuib.ttf'),
        ('SteamSans', 'SteamSansBold', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
         '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'),
    ]
    for regular_name, bold_name, regular_path, bold_path in candidates:
        if os.path.isfile(regular_path):
            try:
                if regular_name not in pdfmetrics.getRegisteredFontNames():
                    pdfmetrics.registerFont(TTFont(regular_name, regular_path))
                if os.path.isfile(bold_path) and bold_name not in pdfmetrics.getRegisteredFontNames():
                    pdfmetrics.registerFont(TTFont(bold_name, bold_path))
                    return regular_name, bold_name
                return regular_name, regular_name
            except Exception:
                continue
    return 'Helvetica', 'Helvetica-Bold'


def generate_steam_pdf_report(games, leaderboard):
    """Генерує PDF-звіт у пам'яті з каталогом ігор Steam та топ-лідербордом по годинах."""
    buffer = io.BytesIO()
    font_regular, font_bold = _register_cyrillic_font()

    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        title="Аналітичний звіт ігрової платформи Steam",
        author="Марк Гапяк",
        rightMargin=1.5 * cm,
        leftMargin=1.5 * cm,
        topMargin=1.5 * cm,
        bottomMargin=1.5 * cm,
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        'SteamTitle', parent=styles['Heading1'], fontName=font_bold,
        fontSize=18, textColor=colors.HexColor('#1b2838'), alignment=1, spaceAfter=10,
    )
    heading_style = ParagraphStyle(
        'SteamHeading', parent=styles['Heading2'], fontName=font_bold,
        fontSize=13, textColor=colors.HexColor('#2a475e'), spaceBefore=14, spaceAfter=8,
    )
    normal_style = ParagraphStyle(
        'SteamNormal', parent=styles['Normal'], fontName=font_regular, fontSize=10, leading=14,
    )

    elements = [
        Paragraph("Аналітичний звіт ігрової платформи Steam", title_style),
        Paragraph(f"Дата формування: {datetime.now().strftime('%d.%m.%Y %H:%M')}", normal_style),
        Spacer(1, 10),
        Paragraph("1. Каталог ігор Steam (ціни, знижки та поточний онлайн)", heading_style),
    ]

    games_data = [['№', 'Назва гри', 'Жанр', 'Ціна, грн', 'Знижка', 'Фінальна', 'Онлайн']]
    for idx, g in enumerate(games, 1):
        games_data.append([
            str(idx),
            str(g['title'])[:30],
            str(g['genre_name'])[:16],
            f"{float(g['price']):.0f}",
            f"-{g['discount_percent']}%" if g['discount_percent'] > 0 else "0%",
            "Free" if float(g['final_price']) == 0 else f"{float(g['final_price']):.0f}",
            f"{g['current_players']:,}".replace(',', ' '),
        ])

    games_table = Table(
        games_data,
        colWidths=[0.8 * cm, 5.8 * cm, 3.1 * cm, 2.0 * cm, 1.7 * cm, 2.1 * cm, 2.3 * cm],
    )
    games_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#1b2838')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('FONTNAME', (0, 0), (-1, 0), font_bold),
        ('FONTNAME', (0, 1), (-1, -1), font_regular),
        ('FONTSIZE', (0, 0), (-1, -1), 8.5),
        ('ALIGN', (3, 0), (-1, -1), 'RIGHT'),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#bdc3c7')),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#f4f6f9')]),
        ('TOPPADDING', (0, 0), (-1, -1), 5),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 5),
    ]))
    elements.append(games_table)

    total_games = len(games)
    total_online = sum(int(g['current_players']) for g in games)
    paid_prices = [float(g['final_price']) for g in games if float(g['price']) > 0]
    avg_paid = sum(paid_prices) / len(paid_prices) if paid_prices else 0.0

    elements.append(Spacer(1, 10))
    elements.append(Paragraph(
        f"<b>Зведена статистика каталогу:</b> всього ігор — {total_games} | "
        f"сумарний поточний онлайн — {total_online:,} гравців | "
        f"середня ціна платної гри (зі знижкою) — {avg_paid:.2f} грн.".replace(',', ' '),
        normal_style,
    ))

    elements.append(Paragraph("2. Топ-10 лідерборду гравців за награними годинами", heading_style))
    lb_data = [['#', 'Гравець', 'Країна', 'Рівень', 'Ігор', 'Годин', 'Улюблена гра']]
    for row in leaderboard[:10]:
        lb_data.append([
            str(row['global_rank']),
            str(row['username']),
            str(row['country']),
            str(row['steam_level']),
            str(row['games_owned']),
            f"{float(row['total_hours']):.1f}",
            str(row['favorite_game'] or '-')[:26],
        ])

    lb_table = Table(
        lb_data,
        colWidths=[0.8 * cm, 3.6 * cm, 2.5 * cm, 1.5 * cm, 1.3 * cm, 2.1 * cm, 6.0 * cm],
    )
    lb_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#2a475e')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('FONTNAME', (0, 0), (-1, 0), font_bold),
        ('FONTNAME', (0, 1), (-1, -1), font_regular),
        ('FONTSIZE', (0, 0), (-1, -1), 8.5),
        ('ALIGN', (3, 0), (5, -1), 'RIGHT'),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#bdc3c7')),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#f4f6f9')]),
        ('TOPPADDING', (0, 0), (-1, -1), 5),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 5),
    ]))
    elements.append(lb_table)

    doc.build(elements)
    buffer.seek(0)
    return buffer
