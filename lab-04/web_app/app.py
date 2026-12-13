import os
import io
import json
from datetime import datetime, date
from decimal import Decimal
from functools import wraps

from flask import (
    Flask, render_template, request, redirect, url_for,
    flash, session, send_file, Response
)
from werkzeug.security import generate_password_hash, check_password_hash

from database import DatabaseConnection
from api import setup_api_routes, API_KEY
from reports import generate_steam_pdf_report
from charts import (
    create_online_players_chart,
    create_leaderboard_hours_chart,
    create_genre_price_chart,
)

app = Flask(__name__)
app.secret_key = os.environ.get('FLASK_SECRET_KEY', 'steam-db-lab04-secret-key-2026')

db = DatabaseConnection()
db.connect()

# Реєструємо REST API endpoints (Рівень 3)
setup_api_routes(app, db)


def _json_serializer(obj):
    if isinstance(obj, (datetime, date)):
        return obj.isoformat()
    if isinstance(obj, Decimal):
        return float(obj)
    return str(obj)


# ----------------------------------------------------------------------------
# Декоратори авторизації та перевірки ролей (Рівень 3)
# ----------------------------------------------------------------------------
def login_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if 'user_id' not in session:
            flash('Будь ласка, увійдіть у систему для доступу до цієї сторінки.', 'error')
            return redirect(url_for('login', next=request.path))
        return f(*args, **kwargs)
    return decorated


def roles_required(*allowed_roles):
    def decorator(f):
        @wraps(f)
        def decorated(*args, **kwargs):
            if 'user_id' not in session:
                flash('Необхідна авторизація.', 'error')
                return redirect(url_for('login'))
            if session.get('role') not in allowed_roles:
                flash('Недостатньо прав доступу для виконання цієї операції.', 'error')
                return redirect(url_for('index'))
            return f(*args, **kwargs)
        return decorated
    return decorator


@app.context_processor
def inject_user():
    return {
        'current_user': {
            'user_id': session.get('user_id'),
            'username': session.get('username'),
            'role': session.get('role'),
        } if 'user_id' in session else None,
        'api_key_hint': API_KEY,
    }


# ----------------------------------------------------------------------------
# Серверна валідація даних гри (Рівень 2)
# ----------------------------------------------------------------------------
def validate_game_form(form, require_app_id=True):
    errors = []
    data = {}

    title = form.get('title', '').strip()
    if len(title) < 2 or len(title) > 150:
        errors.append('Назва гри має містити від 2 до 150 символів.')
    data['title'] = title

    if require_app_id:
        try:
            app_id = int(form.get('app_id', ''))
            if app_id <= 0:
                errors.append('Steam App ID має бути додатним цілим числом.')
            data['app_id'] = app_id
        except ValueError:
            errors.append('Steam App ID має бути числом.')

    try:
        developer_id = int(form.get('developer_id', ''))
        data['developer_id'] = developer_id
    except ValueError:
        errors.append('Оберіть коректного розробника.')

    try:
        genre_id = int(form.get('genre_id', ''))
        data['genre_id'] = genre_id
    except ValueError:
        errors.append('Оберіть коректний жанр.')

    try:
        release_year = int(form.get('release_year', ''))
        current_year = datetime.now().year
        if release_year < 1990 or release_year > current_year:
            errors.append(f'Рік релізу має бути в діапазоні 1990–{current_year}.')
        data['release_year'] = release_year
    except ValueError:
        errors.append('Рік релізу має бути цілим числом.')

    try:
        price = float(form.get('price', '0'))
        if price < 0 or price > 50000:
            errors.append('Ціна має бути від 0 до 50 000 грн.')
        data['price'] = price
    except ValueError:
        errors.append('Ціна має бути коректним числом.')

    try:
        discount = int(form.get('discount_percent', '0'))
        if discount < 0 or discount > 95:
            errors.append('Знижка має бути в межах від 0% до 95%.')
        data['discount_percent'] = discount
    except ValueError:
        errors.append('Знижка має бути цілим числом.')

    try:
        current_players = int(form.get('current_players', '0'))
        peak_players = int(form.get('peak_players', '0'))
        if current_players < 0 or peak_players < 0:
            errors.append('Кількість гравців не може бути відʼємною.')
        if peak_players < current_players:
            peak_players = current_players
        data['current_players'] = current_players
        data['peak_players'] = peak_players
    except ValueError:
        errors.append('Поточний та піковий онлайн мають бути цілими числами.')

    try:
        rating = float(form.get('rating', '8.0'))
        if rating < 0 or rating > 10:
            errors.append('Рейтинг має бути від 0.0 до 10.0.')
        data['rating'] = rating
    except ValueError:
        errors.append('Рейтинг має бути числом.')

    return data, errors


# ----------------------------------------------------------------------------
# Головна сторінка (Dashboard)
# ----------------------------------------------------------------------------
@app.route('/')
def index():
    summary_cursor = db.execute_query(
        """
        SELECT
            (SELECT COUNT(*) FROM games) AS total_games,
            (SELECT COALESCE(SUM(current_players), 0) FROM games) AS total_online,
            (SELECT COUNT(*) FROM players) AS total_players,
            (SELECT COALESCE(SUM(hours_played), 0) FROM player_library) AS total_hours,
            (SELECT COUNT(*) FROM games WHERE discount_percent > 0) AS on_sale_count
        """,
        dict_cursor=True,
    )
    summary = summary_cursor.fetchone() if summary_cursor else {}

    top_games_cursor = db.execute_query(
        "SELECT * FROM games_catalog_view ORDER BY current_players DESC LIMIT 5",
        dict_cursor=True,
    )
    top_games = top_games_cursor.fetchall() if top_games_cursor else []

    top_players_cursor = db.execute_query(
        "SELECT * FROM global_hours_leaderboard ORDER BY global_rank ASC LIMIT 5",
        dict_cursor=True,
    )
    top_players = top_players_cursor.fetchall() if top_players_cursor else []

    return render_template(
        'index.html',
        summary=summary,
        top_games=top_games,
        top_players=top_players,
    )


# ----------------------------------------------------------------------------
# Каталог ігор з пошуком, фільтрацією та сортуванням (Рівень 2 + Рівень 3)
# ----------------------------------------------------------------------------
@app.route('/games')
def games():
    search = request.args.get('q', '').strip()
    genre_id = request.args.get('genre_id', '').strip()
    only_discount = request.args.get('only_discount') == '1'
    max_price = request.args.get('max_price', '').strip()
    sort_by = request.args.get('sort', 'online_desc')

    sort_map = {
        'online_desc': 'current_players DESC, title ASC',
        'price_asc': 'final_price ASC, title ASC',
        'price_desc': 'final_price DESC, title ASC',
        'rating_desc': 'rating DESC NULLS LAST, current_players DESC',
        'year_desc': 'release_year DESC, title ASC',
        'title_asc': 'title ASC',
    }
    order_clause = sort_map.get(sort_by, sort_map['online_desc'])

    conditions = []
    params = []

    if search:
        conditions.append('(title ILIKE %s OR developer_name ILIKE %s)')
        params.extend([f'%{search}%', f'%{search}%'])
    if genre_id.isdigit():
        conditions.append('genre_id = %s')
        params.append(int(genre_id))
    if only_discount:
        conditions.append('discount_percent > 0')
    if max_price:
        try:
            conditions.append('final_price <= %s')
            params.append(float(max_price))
        except ValueError:
            pass

    query = "SELECT * FROM games_catalog_view"
    if conditions:
        query += " WHERE " + " AND ".join(conditions)
    query += f" ORDER BY {order_clause}"

    cursor = db.execute_query(query, tuple(params) if params else None, dict_cursor=True)
    games_list = cursor.fetchall() if cursor else []

    genres_cursor = db.execute_query("SELECT genre_id, name FROM genres ORDER BY name", dict_cursor=True)
    genres_list = genres_cursor.fetchall() if genres_cursor else []

    return render_template(
        'games.html',
        games=games_list,
        genres=genres_list,
        filters={
            'q': search,
            'genre_id': genre_id,
            'only_discount': only_discount,
            'max_price': max_price,
            'sort': sort_by,
        },
    )


@app.route('/games/<int:game_id>')
def game_detail(game_id):
    cursor = db.execute_query(
        "SELECT * FROM games_catalog_view WHERE game_id = %s",
        (game_id,),
        dict_cursor=True,
    )
    game = cursor.fetchone() if cursor else None
    if not game:
        flash('Гру не знайдено.', 'error')
        return redirect(url_for('games'))

    lb_cursor = db.execute_query(
        "SELECT * FROM get_game_leaderboard(%s, 10)",
        (game_id,),
        dict_cursor=True,
    )
    leaderboard = lb_cursor.fetchall() if lb_cursor else []

    reviews_cursor = db.execute_query(
        """
        SELECT r.*, p.username, p.country
        FROM reviews r
        INNER JOIN players p ON r.player_id = p.player_id
        WHERE r.game_id = %s
        ORDER BY r.helpful_count DESC, r.created_at DESC
        """,
        (game_id,),
        dict_cursor=True,
    )
    reviews = reviews_cursor.fetchall() if reviews_cursor else []

    return render_template('game_detail.html', game=game, leaderboard=leaderboard, reviews=reviews)


@app.route('/games/add', methods=['GET', 'POST'])
@roles_required('admin', 'moderator')
def add_game():
    if request.method == 'POST':
        data, errors = validate_game_form(request.form, require_app_id=True)
        if errors:
            for err in errors:
                flash(err, 'error')
        else:
            cursor = db.execute_query(
                """
                INSERT INTO games (app_id, title, developer_id, genre_id, release_year,
                                   price, discount_percent, current_players, peak_players, rating)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING game_id
                """,
                (
                    data['app_id'], data['title'], data['developer_id'], data['genre_id'],
                    data['release_year'], data['price'], data['discount_percent'],
                    data['current_players'], data['peak_players'], data['rating'],
                ),
            )
            if cursor:
                new_id = cursor.fetchone()[0]
                db.log_activity(session['user_id'], 'CREATE', 'games', new_id, f"Додано гру: {data['title']}")
                flash(f"Гру «{data['title']}» успішно додано!", 'success')
                return redirect(url_for('games'))
            flash(f"Помилка додавання гри: {db.last_error}", 'error')

    developers = db.execute_query("SELECT developer_id, name FROM developers ORDER BY name", dict_cursor=True).fetchall()
    genres = db.execute_query("SELECT genre_id, name FROM genres ORDER BY name", dict_cursor=True).fetchall()
    return render_template('add_game.html', developers=developers, genres=genres)


@app.route('/games/edit/<int:game_id>', methods=['GET', 'POST'])
@roles_required('admin', 'moderator')
def edit_game(game_id):
    if request.method == 'POST':
        data, errors = validate_game_form(request.form, require_app_id=False)
        if errors:
            for err in errors:
                flash(err, 'error')
        else:
            cursor = db.execute_query(
                """
                UPDATE games
                SET title = %s, developer_id = %s, genre_id = %s, release_year = %s,
                    price = %s, discount_percent = %s, current_players = %s,
                    peak_players = %s, rating = %s
                WHERE game_id = %s
                """,
                (
                    data['title'], data['developer_id'], data['genre_id'], data['release_year'],
                    data['price'], data['discount_percent'], data['current_players'],
                    data['peak_players'], data['rating'], game_id,
                ),
            )
            if cursor:
                db.log_activity(
                    session['user_id'], 'UPDATE', 'games', game_id,
                    f"Оновлено гру: {data['title']} (ціна={data['price']}, знижка={data['discount_percent']}%)",
                )
                flash(f"Гру «{data['title']}» успішно оновлено!", 'success')
                return redirect(url_for('games'))
            flash(f"Помилка оновлення: {db.last_error}", 'error')

    game_cursor = db.execute_query("SELECT * FROM games WHERE game_id = %s", (game_id,), dict_cursor=True)
    game = game_cursor.fetchone() if game_cursor else None
    if not game:
        flash('Гру не знайдено.', 'error')
        return redirect(url_for('games'))

    developers = db.execute_query("SELECT developer_id, name FROM developers ORDER BY name", dict_cursor=True).fetchall()
    genres = db.execute_query("SELECT genre_id, name FROM genres ORDER BY name", dict_cursor=True).fetchall()
    return render_template('edit_game.html', game=game, developers=developers, genres=genres)


@app.route('/games/delete/<int:game_id>', methods=['POST'])
@roles_required('admin')
def delete_game(game_id):
    cursor = db.execute_query("DELETE FROM games WHERE game_id = %s RETURNING title", (game_id,))
    if cursor:
        row = cursor.fetchone()
        if row:
            db.log_activity(session['user_id'], 'DELETE', 'games', game_id, f"Видалено гру: {row[0]}")
            flash(f"Гру «{row[0]}» видалено з каталогу.", 'success')
        else:
            flash('Гру не знайдено.', 'error')
    else:
        flash(f"Помилка видалення: {db.last_error}", 'error')
    return redirect(url_for('games'))


# ----------------------------------------------------------------------------
# Лідерборд гравців по годинах
# ----------------------------------------------------------------------------
@app.route('/leaderboard')
def leaderboard():
    selected_game_id = request.args.get('game_id', '').strip()

    global_cursor = db.execute_query(
        "SELECT * FROM global_hours_leaderboard ORDER BY global_rank ASC",
        dict_cursor=True,
    )
    global_lb = global_cursor.fetchall() if global_cursor else []

    games_cursor = db.execute_query("SELECT game_id, title FROM games ORDER BY current_players DESC", dict_cursor=True)
    games_list = games_cursor.fetchall() if games_cursor else []

    game_lb = []
    selected_game_title = None
    if selected_game_id.isdigit():
        gid = int(selected_game_id)
        for g in games_list:
            if g['game_id'] == gid:
                selected_game_title = g['title']
                break
        if selected_game_title:
            c = db.execute_query("SELECT * FROM get_game_leaderboard(%s, 15)", (gid,), dict_cursor=True)
            game_lb = c.fetchall() if c else []

    return render_template(
        'leaderboard.html',
        global_lb=global_lb,
        games=games_list,
        selected_game_id=selected_game_id,
        selected_game_title=selected_game_title,
        game_lb=game_lb,
    )


# ----------------------------------------------------------------------------
# Гравці та купівля гри (збережена процедура purchase_game)
# ----------------------------------------------------------------------------
@app.route('/players', methods=['GET', 'POST'])
def players():
    if request.method == 'POST':
        if 'user_id' not in session:
            flash('Увійдіть у систему, щоб оформлювати покупки.', 'error')
            return redirect(url_for('login'))
        try:
            player_id = int(request.form['player_id'])
            game_id = int(request.form['game_id'])
            cursor = db.execute_query("SELECT * FROM purchase_game(%s, %s)", (player_id, game_id), dict_cursor=True)
            if cursor:
                res = cursor.fetchone()
                if res['success']:
                    db.log_activity(
                        session['user_id'], 'PURCHASE', 'player_library', game_id,
                        f"Гравець #{player_id} купив гру #{game_id} за {res['paid_amount']} грн",
                    )
                    flash(f"{res['message']} (Сплачено: {res['paid_amount']} грн, залишок: {res['remaining_balance']} грн)", 'success')
                else:
                    flash(res['message'], 'error')
        except (ValueError, KeyError):
            flash('Некоректні дані для купівлі гри.', 'error')
        return redirect(url_for('players'))

    players_list = db.execute_query(
        "SELECT * FROM players ORDER BY steam_level DESC, username ASC",
        dict_cursor=True,
    ).fetchall()
    games_list = db.execute_query(
        "SELECT game_id, title, final_price, discount_percent FROM games_catalog_view ORDER BY title",
        dict_cursor=True,
    ).fetchall()
    return render_template('players.html', players=players_list, games=games_list)


# ----------------------------------------------------------------------------
# Аналітика, графіки та розпродаж розробника (Рівень 2 + Рівень 3)
# ----------------------------------------------------------------------------
@app.route('/analytics', methods=['GET', 'POST'])
def analytics():
    if request.method == 'POST':
        if session.get('role') not in ('admin', 'moderator'):
            flash('Запускати розпродаж можуть лише адміністратори та модератори.', 'error')
            return redirect(url_for('analytics'))
        try:
            dev_id = int(request.form['developer_id'])
            discount = int(request.form['discount_percent'])
            cursor = db.execute_query("SELECT * FROM apply_developer_sale(%s, %s)", (dev_id, discount), dict_cursor=True)
            if cursor:
                updated = cursor.fetchall()
                db.log_activity(
                    session['user_id'], 'SALE', 'games', dev_id,
                    f"Встановлено знижку {discount}% для розробника #{dev_id} (оновлено ігор: {len(updated)})",
                )
                flash(f"Розпродаж -{discount}% застосовано! Оновлено платних ігор: {len(updated)}.", 'success')
            else:
                flash(f"Помилка застосування знижки: {db.last_error}", 'error')
        except (ValueError, KeyError):
            flash('Некоректні параметри розпродажу.', 'error')
        return redirect(url_for('analytics'))

    genre_stats = db.execute_query(
        "SELECT * FROM genre_statistics_view ORDER BY total_current_players DESC",
        dict_cursor=True,
    ).fetchall()
    developers = db.execute_query("SELECT developer_id, name FROM developers ORDER BY name", dict_cursor=True).fetchall()

    online_chart = create_online_players_chart(db)
    hours_chart = create_leaderboard_hours_chart(db)
    price_chart = create_genre_price_chart(db)

    return render_template(
        'analytics.html',
        genre_stats=genre_stats,
        developers=developers,
        online_chart=online_chart,
        hours_chart=hours_chart,
        price_chart=price_chart,
    )


# ----------------------------------------------------------------------------
# Генерація PDF-звіту (Рівень 3)
# ----------------------------------------------------------------------------
@app.route('/reports/pdf')
@login_required
def download_pdf_report():
    games_list = db.execute_query(
        "SELECT * FROM games_catalog_view ORDER BY current_players DESC",
        dict_cursor=True,
    ).fetchall()
    leaderboard = db.execute_query(
        "SELECT * FROM global_hours_leaderboard ORDER BY global_rank ASC LIMIT 10",
        dict_cursor=True,
    ).fetchall()

    pdf_buffer = generate_steam_pdf_report(games_list, leaderboard)
    db.log_activity(session['user_id'], 'REPORT_PDF', 'games', None, 'Згенеровано PDF-звіт Steam')
    filename = f"steam_report_{datetime.now().strftime('%Y%m%d_%H%M')}.pdf"
    return send_file(pdf_buffer, mimetype='application/pdf', as_attachment=True, download_name=filename)


# ----------------------------------------------------------------------------
# Адміністрування: Журнал дій + Аудит цін + Резервне копіювання (Рівень 3)
# ----------------------------------------------------------------------------
@app.route('/admin/audit')
@roles_required('admin')
def admin_audit():
    activity_logs = db.execute_query(
        """
        SELECT a.log_id, COALESCE(u.username, 'system/api') AS username,
               a.action, a.table_name, a.record_id, a.details, a.created_at
        FROM activity_log a
        LEFT JOIN users u ON a.user_id = u.user_id
        ORDER BY a.created_at DESC
        LIMIT 50
        """,
        dict_cursor=True,
    ).fetchall()

    price_logs = db.execute_query(
        """
        SELECT pa.audit_id, g.title, pa.old_price, pa.new_price,
               pa.old_discount, pa.new_discount, pa.changed_by, pa.changed_at
        FROM price_audit pa
        INNER JOIN games g ON pa.game_id = g.game_id
        ORDER BY pa.changed_at DESC
        LIMIT 30
        """,
        dict_cursor=True,
    ).fetchall()

    return render_template('audit.html', activity_logs=activity_logs, price_logs=price_logs)


@app.route('/admin/backup')
@roles_required('admin')
def admin_backup():
    tables = ['developers', 'genres', 'games', 'players', 'player_library', 'reviews', 'price_audit']
    snapshot = {
        'database': 'steam_db',
        'exported_at': datetime.now().isoformat(),
        'exported_by': session.get('username'),
        'tables': {},
    }
    for tbl in tables:
        cursor = db.execute_query(f"SELECT * FROM {tbl}", dict_cursor=True)
        snapshot['tables'][tbl] = [dict(r) for r in cursor.fetchall()] if cursor else []

    db.log_activity(session['user_id'], 'BACKUP', 'all_tables', None, 'Створено резервну копію БД (JSON)')
    payload = json.dumps(snapshot, ensure_ascii=False, indent=2, default=_json_serializer)
    filename = f"steam_db_backup_{datetime.now().strftime('%Y%m%d_%H%M%S')}.json"
    return Response(
        payload,
        mimetype='application/json',
        headers={'Content-Disposition': f'attachment; filename={filename}'},
    )


# ----------------------------------------------------------------------------
# Аутентифікація: Вхід, Реєстрація, Вихід (Рівень 3)
# ----------------------------------------------------------------------------
@app.route('/login', methods=['GET', 'POST'])
def login():
    if request.method == 'POST':
        username = request.form.get('username', '').strip()
        password = request.form.get('password', '')
        cursor = db.execute_query(
            "SELECT user_id, username, password_hash, role FROM users WHERE username = %s",
            (username,),
            dict_cursor=True,
        )
        user = cursor.fetchone() if cursor else None
        if user and check_password_hash(user['password_hash'], password):
            session['user_id'] = user['user_id']
            session['username'] = user['username']
            session['role'] = user['role']
            db.log_activity(user['user_id'], 'LOGIN', 'users', user['user_id'], f"Вхід користувача {user['username']}")
            flash(f"Вітаємо, {user['username']} (роль: {user['role']})!", 'success')
            return redirect(request.args.get('next') or url_for('index'))
        flash('Невірний логін або пароль.', 'error')
    return render_template('login.html')


@app.route('/register', methods=['GET', 'POST'])
def register():
    if request.method == 'POST':
        username = request.form.get('username', '').strip()
        email = request.form.get('email', '').strip()
        password = request.form.get('password', '')
        confirm = request.form.get('confirm_password', '')

        errors = []
        if len(username) < 3 or len(username) > 50:
            errors.append('Логін має містити від 3 до 50 символів.')
        if '@' not in email or '.' not in email:
            errors.append('Введіть коректну email-адресу.')
        if len(password) < 6:
            errors.append('Пароль має містити щонайменше 6 символів.')
        if password != confirm:
            errors.append('Паролі не співпадають.')

        if errors:
            for e in errors:
                flash(e, 'error')
        else:
            pw_hash = generate_password_hash(password, method='pbkdf2:sha256')
            cursor = db.execute_query(
                "INSERT INTO users (username, password_hash, email, role) VALUES (%s, %s, %s, 'user') RETURNING user_id",
                (username, pw_hash, email),
            )
            if cursor:
                uid = cursor.fetchone()[0]
                db.log_activity(uid, 'REGISTER', 'users', uid, f"Реєстрація нового користувача {username}")
                flash('Реєстрація успішна! Тепер ви можете увійти.', 'success')
                return redirect(url_for('login'))
            flash('Користувач із таким логіном або email вже існує.', 'error')

    return render_template('register.html')


@app.route('/logout')
def logout():
    if 'user_id' in session:
        db.log_activity(session['user_id'], 'LOGOUT', 'users', session['user_id'], f"Вихід користувача {session.get('username')}")
    session.clear()
    flash('Ви вийшли з акаунту.', 'success')
    return redirect(url_for('index'))


if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
