import os
from functools import wraps
from flask import jsonify, request

API_KEY = os.environ.get('STEAM_API_KEY', 'steam-lab04-secret-key')


def require_api_key(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        api_key = request.headers.get('X-API-Key') or request.args.get('api_key')
        if api_key != API_KEY:
            return jsonify({'success': False, 'error': 'Invalid or missing X-API-Key'}), 401
        return f(*args, **kwargs)
    return decorated


def setup_api_routes(app, db):
    """Реєструє REST API endpoints для інтеграції із зовнішніми системами."""

    @app.route('/api/games', methods=['GET'])
    @require_api_key
    def api_get_games():
        genre = request.args.get('genre')
        query = "SELECT * FROM games_catalog_view"
        params = []
        if genre:
            query += " WHERE genre_name ILIKE %s"
            params.append(f"%{genre}%")
        query += " ORDER BY current_players DESC"

        cursor = db.execute_query(query, tuple(params) if params else None, dict_cursor=True)
        if not cursor:
            return jsonify({'success': False, 'error': 'Database query failed'}), 500

        rows = cursor.fetchall()
        data = [
            {
                'game_id': r['game_id'],
                'app_id': r['app_id'],
                'title': r['title'],
                'developer': r['developer_name'],
                'genre': r['genre_name'],
                'release_year': r['release_year'],
                'price': float(r['price']),
                'discount_percent': r['discount_percent'],
                'final_price': float(r['final_price']),
                'current_players': r['current_players'],
                'peak_players': r['peak_players'],
                'rating': float(r['rating']) if r['rating'] is not None else None,
            }
            for r in rows
        ]
        return jsonify({'success': True, 'count': len(data), 'data': data})

    @app.route('/api/games/<int:game_id>', methods=['GET'])
    @require_api_key
    def api_get_game_detail(game_id):
        cursor = db.execute_query(
            "SELECT * FROM games_catalog_view WHERE game_id = %s",
            (game_id,),
            dict_cursor=True,
        )
        if not cursor:
            return jsonify({'success': False, 'error': 'Database query failed'}), 500
        row = cursor.fetchone()
        if not row:
            return jsonify({'success': False, 'error': 'Game not found'}), 404

        lb_cursor = db.execute_query("SELECT * FROM get_game_leaderboard(%s, 5)", (game_id,), dict_cursor=True)
        leaderboard = [
            {
                'rank': r['rank_pos'],
                'username': r['username'],
                'country': r['country'],
                'hours_played': float(r['hours_played']),
            }
            for r in (lb_cursor.fetchall() if lb_cursor else [])
        ]

        return jsonify({
            'success': True,
            'data': {
                'game_id': row['game_id'],
                'app_id': row['app_id'],
                'title': row['title'],
                'developer': row['developer_name'],
                'genre': row['genre_name'],
                'release_year': row['release_year'],
                'price': float(row['price']),
                'discount_percent': row['discount_percent'],
                'final_price': float(row['final_price']),
                'current_players': row['current_players'],
                'peak_players': row['peak_players'],
                'rating': float(row['rating']) if row['rating'] is not None else None,
                'top_players': leaderboard,
            },
        })

    @app.route('/api/games', methods=['POST'])
    @require_api_key
    def api_create_game():
        payload = request.get_json(silent=True) or {}
        required = ['app_id', 'title', 'developer_id', 'genre_id', 'release_year', 'price']
        missing = [f for f in required if f not in payload]
        if missing:
            return jsonify({'success': False, 'error': f"Missing fields: {', '.join(missing)}"}), 400

        cursor = db.execute_query(
            """
            INSERT INTO games (app_id, title, developer_id, genre_id, release_year,
                               price, discount_percent, current_players, peak_players, rating)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING game_id
            """,
            (
                int(payload['app_id']),
                payload['title'],
                int(payload['developer_id']),
                int(payload['genre_id']),
                int(payload['release_year']),
                float(payload['price']),
                int(payload.get('discount_percent', 0)),
                int(payload.get('current_players', 0)),
                int(payload.get('peak_players', payload.get('current_players', 0))),
                float(payload.get('rating', 8.0)),
            ),
        )
        if not cursor:
            return jsonify({'success': False, 'error': db.last_error or 'Failed to create game'}), 400

        game_id = cursor.fetchone()[0]
        db.log_activity(None, 'API_CREATE', 'games', game_id, f"Створено гру через API: {payload['title']}")
        return jsonify({'success': True, 'game_id': game_id, 'message': 'Game created'}), 201

    @app.route('/api/leaderboard', methods=['GET'])
    @require_api_key
    def api_leaderboard():
        limit = min(int(request.args.get('limit', 10)), 50)
        cursor = db.execute_query(
            "SELECT * FROM global_hours_leaderboard ORDER BY global_rank ASC LIMIT %s",
            (limit,),
            dict_cursor=True,
        )
        rows = cursor.fetchall() if cursor else []
        data = [
            {
                'rank': r['global_rank'],
                'username': r['username'],
                'country': r['country'],
                'steam_level': r['steam_level'],
                'games_owned': r['games_owned'],
                'total_hours': float(r['total_hours']),
                'favorite_game': r['favorite_game'],
            }
            for r in rows
        ]
        return jsonify({'success': True, 'count': len(data), 'data': data})

    @app.route('/api/stats', methods=['GET'])
    @require_api_key
    def api_stats():
        cursor = db.execute_query(
            "SELECT * FROM genre_statistics_view ORDER BY total_current_players DESC",
            dict_cursor=True,
        )
        rows = cursor.fetchall() if cursor else []
        data = [
            {
                'genre': r['genre_name'],
                'games_count': r['games_count'],
                'total_current_players': r['total_current_players'],
                'avg_price': float(r['avg_price']),
                'avg_final_price': float(r['avg_final_price']),
                'avg_rating': float(r['avg_rating']),
            }
            for r in rows
        ]
        return jsonify({'success': True, 'data': data})
