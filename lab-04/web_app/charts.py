import io
import base64
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt


def _fig_to_base64():
    img = io.BytesIO()
    plt.savefig(img, format='png', dpi=110, bbox_inches='tight', facecolor='#1b2838')
    img.seek(0)
    encoded = base64.b64encode(img.getvalue()).decode('utf-8')
    plt.close()
    return encoded


def create_online_players_chart(db):
    """Графік 1: Топ-10 ігор Steam за поточним онлайном гравців."""
    cursor = db.execute_query(
        "SELECT title, current_players FROM games ORDER BY current_players DESC LIMIT 10"
    )
    data = cursor.fetchall() if cursor else []
    if not data:
        return None

    titles = [row[0][:22] for row in reversed(data)]
    players = [row[1] / 1000.0 for row in reversed(data)]

    fig, ax = plt.subplots(figsize=(9, 5))
    fig.patch.set_facecolor('#1b2838')
    ax.set_facecolor('#171a21')

    bars = ax.barh(titles, players, color='#66c0f4', edgecolor='#2a475e')
    for bar in bars:
        width = bar.get_width()
        ax.text(width + max(players) * 0.015, bar.get_y() + bar.get_height() / 2,
                f'{width:.1f}k', va='center', color='#c7d5e0', fontsize=9, fontweight='bold')

    ax.set_xlabel('Поточний онлайн (тис. гравців)', color='#c7d5e0', fontsize=10)
    ax.set_title('Топ-10 ігор за кількістю активних гравців', color='#ffffff', fontsize=12, fontweight='bold')
    ax.tick_params(colors='#c7d5e0')
    ax.set_xlim(0, max(players) * 1.18)
    ax.grid(axis='x', color='#2a475e', alpha=0.5)
    plt.tight_layout()
    return _fig_to_base64()


def create_leaderboard_hours_chart(db):
    """Графік 2: Топ-10 гравців лідерборду за сумарними годинами у іграх."""
    cursor = db.execute_query(
        "SELECT username, total_hours FROM global_hours_leaderboard ORDER BY total_hours DESC LIMIT 10"
    )
    data = cursor.fetchall() if cursor else []
    if not data:
        return None

    users = [row[0] for row in data]
    hours = [float(row[1]) for row in data]

    fig, ax = plt.subplots(figsize=(9, 4.8))
    fig.patch.set_facecolor('#1b2838')
    ax.set_facecolor('#171a21')

    bars = ax.bar(users, hours, color='#a4d007', edgecolor='#4c6b22')
    for bar in bars:
        height = bar.get_height()
        ax.text(bar.get_x() + bar.get_width() / 2, height + max(hours) * 0.015,
                f'{int(height)} год', ha='center', va='bottom', color='#c7d5e0', fontsize=8.5, fontweight='bold')

    ax.set_ylabel('Награно годин', color='#c7d5e0', fontsize=10)
    ax.set_title('Топ-10 гравців за загальним часом у іграх Steam', color='#ffffff', fontsize=12, fontweight='bold')
    ax.tick_params(colors='#c7d5e0')
    plt.xticks(rotation=30, ha='right')
    ax.set_ylim(0, max(hours) * 1.15)
    ax.grid(axis='y', color='#2a475e', alpha=0.5)
    plt.tight_layout()
    return _fig_to_base64()


def create_genre_price_chart(db):
    """Графік 3: Середня ціна ігор (базова vs зі знижкою) по жанрах."""
    cursor = db.execute_query(
        """
        SELECT genre_name, avg_price, avg_final_price
        FROM genre_statistics_view
        WHERE games_count > 0
        ORDER BY avg_price DESC
        """
    )
    data = cursor.fetchall() if cursor else []
    if not data:
        return None

    genres = [row[0] for row in data]
    base_prices = [float(row[1]) for row in data]
    final_prices = [float(row[2]) for row in data]
    x = range(len(genres))

    fig, ax = plt.subplots(figsize=(9, 4.8))
    fig.patch.set_facecolor('#1b2838')
    ax.set_facecolor('#171a21')

    width = 0.38
    ax.bar([i - width / 2 for i in x], base_prices, width=width, label='Базова ціна (грн)', color='#66c0f4')
    ax.bar([i + width / 2 for i in x], final_prices, width=width, label='Ціна зі знижкою (грн)', color='#a4d007')

    ax.set_xticks(list(x))
    ax.set_xticklabels(genres, rotation=28, ha='right', color='#c7d5e0')
    ax.set_ylabel('Середня ціна (грн)', color='#c7d5e0', fontsize=10)
    ax.set_title('Порівняння базової та акційної ціни ігор за жанрами', color='#ffffff', fontsize=12, fontweight='bold')
    ax.tick_params(colors='#c7d5e0')
    ax.legend(facecolor='#1b2838', edgecolor='#2a475e', labelcolor='#ffffff')
    ax.grid(axis='y', color='#2a475e', alpha=0.5)
    plt.tight_layout()
    return _fig_to_base64()
