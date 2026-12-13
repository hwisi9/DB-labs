from database import DatabaseConnection


def get_all_games(db):
    query = """
        SELECT game_id, app_id, title, developer_name, genre_name,
               release_year, price, discount_percent, final_price,
               current_players, rating
        FROM games_catalog_view
        ORDER BY current_players DESC, title ASC
    """
    cursor = db.execute_query(query)
    return cursor.fetchall() if cursor else []


def get_developers(db):
    cursor = db.execute_query(
        "SELECT developer_id, name, country, founded_year FROM developers ORDER BY developer_id"
    )
    return cursor.fetchall() if cursor else []


def get_genres(db):
    cursor = db.execute_query("SELECT genre_id, name FROM genres ORDER BY genre_id")
    return cursor.fetchall() if cursor else []


def get_players(db):
    cursor = db.execute_query(
        "SELECT player_id, username, country, steam_level, wallet_balance, status FROM players ORDER BY player_id"
    )
    return cursor.fetchall() if cursor else []


def add_game(db, app_id, title, developer_id, genre_id, release_year, price, discount, current_players, peak_players, rating):
    query = """
        INSERT INTO games (app_id, title, developer_id, genre_id, release_year,
                           price, discount_percent, current_players, peak_players, rating)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
        RETURNING game_id
    """
    cursor = db.execute_query(
        query,
        (app_id, title, developer_id, genre_id, release_year, price, discount, current_players, peak_players, rating),
    )
    if cursor:
        game_id = cursor.fetchone()[0]
        print(f"[OK] Гру '{title}' успішно додано з ID = {game_id}")
        return game_id
    return None


def update_game_price(db, game_id, new_price, new_discount):
    query = """
        UPDATE games
        SET price = %s, discount_percent = %s
        WHERE game_id = %s
        RETURNING title, price, discount_percent
    """
    cursor = db.execute_query(query, (new_price, new_discount, game_id))
    if cursor:
        row = cursor.fetchone()
        if row:
            print(f"[OK] Оновлено '{row[0]}': ціна = {row[1]} грн, знижка = {row[2]}%")
            return True
        print(f"[!] Гру з ID {game_id} не знайдено.")
    return False


def delete_game(db, game_id):
    query = "DELETE FROM games WHERE game_id = %s RETURNING title"
    cursor = db.execute_query(query, (game_id,))
    if cursor:
        row = cursor.fetchone()
        if row:
            print(f"[OK] Гру '{row[0]}' (ID {game_id}) видалено.")
            return True
        print(f"[!] Гру з ID {game_id} не знайдено.")
    return False


def search_games(db, term):
    query = """
        SELECT game_id, app_id, title, developer_name, genre_name,
               release_year, price, discount_percent, final_price,
               current_players, rating
        FROM games_catalog_view
        WHERE title ILIKE %s OR developer_name ILIKE %s OR genre_name ILIKE %s
        ORDER BY current_players DESC
    """
    pattern = f"%{term}%"
    cursor = db.execute_query(query, (pattern, pattern, pattern))
    return cursor.fetchall() if cursor else []


def get_global_leaderboard(db):
    query = """
        SELECT global_rank, username, country, steam_level, games_owned,
               total_hours, total_spent, COALESCE(favorite_game, '-')
        FROM global_hours_leaderboard
        ORDER BY global_rank ASC
        LIMIT 10
    """
    cursor = db.execute_query(query)
    return cursor.fetchall() if cursor else []


def get_game_leaderboard(db, game_id):
    cursor = db.execute_query("SELECT * FROM get_game_leaderboard(%s, 10)", (game_id,))
    return cursor.fetchall() if cursor else []


def purchase_game_for_player(db, player_id, game_id):
    cursor = db.execute_query("SELECT * FROM purchase_game(%s, %s)", (player_id, game_id))
    if cursor:
        row = cursor.fetchone()
        status = "OK" if row[0] else "ПОМИЛКА"
        print(f"[{status}] {row[1]} | Сплачено: {row[2]} грн | Залишок: {row[3]} грн")


def display_games(games):
    if not games:
        print("Ігри не знайдено.")
        return
    print("\n" + "-" * 135)
    print(
        f"{'ID':<4} {'Назва гри':<36} {'Розробник':<22} {'Жанр':<18} "
        f"{'Рік':<5} {'Ціна':<9} {'Зн.%':<5} {'Фінальна':<9} {'Онлайн':<10} {'Рейт.'}"
    )
    print("-" * 135)
    for g in games:
        print(
            f"{g[0]:<4} {g[2][:34]:<36} {g[3][:20]:<22} {g[4][:16]:<18} "
            f"{g[5]:<5} {g[6]:<9.2f} {g[7]:<5} {g[8]:<9.2f} {g[9]:<10} {g[10] or '-'}"
        )
    print("-" * 135)


def display_leaderboard(rows):
    if not rows:
        print("Дані лідерборду відсутні.")
        return
    print("\n" + "-" * 115)
    print(
        f"{'#':<4} {'Гравець':<20} {'Країна':<14} {'Рівень':<8} {'Ігор':<6} "
        f"{'Годин усього':<14} {'Витрачено':<12} {'Улюблена гра'}"
    )
    print("-" * 115)
    for r in rows:
        print(
            f"{r[0]:<4} {r[1]:<20} {r[2]:<14} {r[3]:<8} {r[4]:<6} "
            f"{r[5]:<14.1f} {r[6]:<12.2f} {r[7]}"
        )
    print("-" * 115)


def main_menu():
    print("\n" + "=" * 55)
    print("  STEAM DATABASE — КОНСОЛЬНА СИСТЕМА УПРАВЛІННЯ (CRUD)")
    print("=" * 55)
    print("1. Переглянути каталог ігор (Read)")
    print("2. Додати нову гру (Create)")
    print("3. Оновити ціну та знижку гри (Update)")
    print("4. Видалити гру (Delete)")
    print("5. Пошук ігор за назвою / розробником / жанром")
    print("6. Глобальний топ лідерборду гравців за годинами")
    print("7. Лідерборд гравців по конкретній грі")
    print("8. Купити гру гравцю (збережена процедура purchase_game)")
    print("9. Статистика по жанрах (VIEW genre_statistics_view)")
    print("0. Вихід")
    print("=" * 55)
    return input("Оберіть опцію: ").strip()


def main():
    db = DatabaseConnection()
    if not db.connect():
        return

    try:
        while True:
            choice = main_menu()

            if choice == '1':
                display_games(get_all_games(db))

            elif choice == '2':
                print("\n--- Додавання нової гри ---")
                try:
                    app_id = int(input("Steam App ID (число): "))
                    title = input("Назва гри: ").strip()
                    print("\nРозробники:")
                    for d in get_developers(db):
                        print(f"  {d[0]}. {d[1]} ({d[2]})")
                    developer_id = int(input("ID розробника: "))
                    print("\nЖанри:")
                    for g in get_genres(db):
                        print(f"  {g[0]}. {g[1]}")
                    genre_id = int(input("ID жанру: "))
                    release_year = int(input("Рік релізу: "))
                    price = float(input("Базова ціна (грн): "))
                    discount = int(input("Знижка (0-95%): "))
                    current_players = int(input("Поточний онлайн гравців: "))
                    peak_players = int(input("Піковий онлайн гравців: "))
                    rating = float(input("Рейтинг (0.0 - 10.0): "))
                    add_game(db, app_id, title, developer_id, genre_id, release_year, price, discount, current_players, peak_players, rating)
                except ValueError:
                    print("[!] Помилка введення: перевірте формат числових полів.")

            elif choice == '3':
                display_games(get_all_games(db))
                try:
                    game_id = int(input("\nID гри для оновлення: "))
                    new_price = float(input("Нова ціна (грн): "))
                    new_discount = int(input("Нова знижка (0-95%): "))
                    update_game_price(db, game_id, new_price, new_discount)
                except ValueError:
                    print("[!] Некоректний формат числа.")

            elif choice == '4':
                display_games(get_all_games(db))
                try:
                    game_id = int(input("\nID гри для видалення: "))
                    confirm = input(f"Ви впевнені, що хочете видалити гру ID {game_id}? (так/ні): ").strip().lower()
                    if confirm == 'так':
                        delete_game(db, game_id)
                except ValueError:
                    print("[!] Некоректний ID.")

            elif choice == '5':
                term = input("\nВведіть пошуковий запит (назва, розробник або жанр): ").strip()
                display_games(search_games(db, term))

            elif choice == '6':
                display_leaderboard(get_global_leaderboard(db))

            elif choice == '7':
                display_games(get_all_games(db))
                try:
                    game_id = int(input("\nВведіть ID гри для перегляду лідерборду: "))
                    rows = get_game_leaderboard(db, game_id)
                    if not rows:
                        print("Для цієї гри ще немає записів у бібліотеках гравців.")
                    else:
                        print("\n" + "-" * 85)
                        print(f"{'Місце':<7} {'Гравець':<22} {'Країна':<14} {'Рівень':<8} {'Годин':<12} {'Досягнення'}")
                        print("-" * 85)
                        for r in rows:
                            print(f"{r[0]:<7} {r[2]:<22} {r[3]:<14} {r[4]:<8} {r[5]:<12.1f} {r[6]}")
                        print("-" * 85)
                except ValueError:
                    print("[!] Некоректний ID гри.")

            elif choice == '8':
                print("\nГравці:")
                for p in get_players(db):
                    print(f"  {p[0]}. {p[1]} ({p[2]}) | Баланс: {p[4]} грн | Статус: {p[5]}")
                display_games(get_all_games(db))
                try:
                    player_id = int(input("\nID гравця: "))
                    game_id = int(input("ID гри: "))
                    purchase_game_for_player(db, player_id, game_id)
                except ValueError:
                    print("[!] Некоректний формат ID.")

            elif choice == '9':
                cursor = db.execute_query(
                    "SELECT genre_name, games_count, total_current_players, avg_price, avg_rating FROM genre_statistics_view ORDER BY total_current_players DESC"
                )
                if cursor:
                    print("\n" + "-" * 90)
                    print(f"{'Жанр':<25} {'Ігор':<8} {'Онлайн зараз':<18} {'Сер. ціна':<14} {'Сер. рейтинг'}")
                    print("-" * 90)
                    for row in cursor.fetchall():
                        print(f"{row[0]:<25} {row[1]:<8} {row[2]:<18} {row[3]:<14.2f} {row[4]:.2f}")
                    print("-" * 90)

            elif choice == '0':
                print("До побачення!")
                break
            else:
                print("[!] Невірна опція, спробуйте ще раз.")

            input("\nНатисніть Enter для продовження...")
    finally:
        db.disconnect()


if __name__ == '__main__':
    main()
