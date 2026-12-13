import os
import psycopg2


def load_env_file():
    """Завантажує змінні оточення з файлу .env (якщо він існує)."""
    for candidate in (
        os.path.join(os.path.dirname(__file__), '.env'),
        os.path.join(os.path.dirname(__file__), '..', '.env'),
    ):
        if os.path.isfile(candidate):
            with open(candidate, 'r', encoding='utf-8') as f:
                for line in f:
                    line = line.strip()
                    if line and not line.startswith('#') and '=' in line:
                        key, value = line.split('=', 1)
                        os.environ.setdefault(key.strip(), value.strip())
            break


class DatabaseConnection:
    """Клас для керування підключенням та виконанням SQL-запитів у PostgreSQL."""

    def __init__(self, dbname=None, user=None, password=None, host=None, port=None):
        load_env_file()
        self.conn_params = {
            'dbname': dbname or os.environ.get('DB_NAME', 'steam_db'),
            'user': user or os.environ.get('DB_USER', 'postgres'),
            'password': password or os.environ.get('DB_PASSWORD', 'password'),
            'host': host or os.environ.get('DB_HOST', 'localhost'),
            'port': int(port or os.environ.get('DB_PORT', 5432)),
        }
        self.conn = None

    def connect(self):
        try:
            self.conn = psycopg2.connect(**self.conn_params)
            print("Успішне підключення до бази даних Steam PostgreSQL.")
            return True
        except Exception as e:
            print(f"Помилка підключення до БД: {e}")
            return False

    def disconnect(self):
        if self.conn and not self.conn.closed:
            self.conn.close()
            print("З'єднання з базою даних закрито.")

    def execute_query(self, query, params=None):
        """Виконує параметризований SQL-запит із захистом від SQL-ін'єкцій."""
        try:
            cursor = self.conn.cursor()
            cursor.execute(query, params)
            self.conn.commit()
            return cursor
        except Exception as e:
            if self.conn:
                self.conn.rollback()
            print(f"Помилка виконання запиту: {e}")
            return None
