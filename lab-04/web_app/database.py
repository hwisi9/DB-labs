import os
import psycopg2
from psycopg2.extras import RealDictCursor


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
    """Клас для роботи з PostgreSQL у вебзастосунку Steam DB."""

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
        self.last_error = None

    def connect(self):
        try:
            self.conn = psycopg2.connect(**self.conn_params)
            self.last_error = None
            return True
        except Exception as e:
            self.last_error = str(e)
            print(f"Помилка підключення до БД: {e}")
            return False

    def ensure_connection(self):
        if self.conn is None or self.conn.closed:
            return self.connect()
        return True

    def disconnect(self):
        if self.conn and not self.conn.closed:
            self.conn.close()

    def execute_query(self, query, params=None, dict_cursor=False):
        """Виконує параметризований запит і повертає курсор (або None при помилці)."""
        if not self.ensure_connection():
            return None
        try:
            factory = RealDictCursor if dict_cursor else None
            cursor = self.conn.cursor(cursor_factory=factory)
            cursor.execute(query, params)
            self.conn.commit()
            self.last_error = None
            return cursor
        except Exception as e:
            if self.conn and not self.conn.closed:
                self.conn.rollback()
            self.last_error = str(e)
            print(f"Помилка виконання запиту: {e}")
            return None

    def log_activity(self, user_id, action, table_name, record_id=None, details=None):
        """Записує подію користувача у таблицю activity_log через збережену функцію."""
        self.execute_query(
            "SELECT log_activity(%s, %s, %s, %s, %s)",
            (user_id, action, table_name, record_id, details),
        )
