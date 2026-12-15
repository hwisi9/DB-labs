--
-- PostgreSQL database dump
--

\restrict skIDAFotSgZoyAqD979X7r2rbtlnn5gBFyCqVPnz8caqMAnEYkO6Waa7T5FItG1

-- Dumped from database version 18.7
-- Dumped by pg_dump version 18.7

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: cascade_recalc_developer_rating(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.cascade_recalc_developer_rating() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    dev_avg DECIMAL(3, 1);
BEGIN
    IF NEW.rating IS DISTINCT FROM OLD.rating THEN
        SELECT COALESCE(ROUND(AVG(rating)::numeric, 1), 0.0)
        INTO dev_avg
        FROM games
        WHERE developer_id = NEW.developer_id;

        UPDATE developers
        SET avg_game_rating = dev_avg
        WHERE developer_id = NEW.developer_id;

        INSERT INTO audit_log (table_name, operation, record_id, old_values, new_values, changed_by)
        VALUES (
            'games',
            'UPDATE',
            NEW.game_id,
            jsonb_build_object('rating', OLD.rating, 'developer_id', OLD.developer_id),
            jsonb_build_object('rating', NEW.rating, 'developer_id', NEW.developer_id, 'developer_avg_rating', dev_avg),
            current_user
        );
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION public.cascade_recalc_developer_rating() OWNER TO postgres;

--
-- Name: cascade_recalc_game_rating(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.cascade_recalc_game_rating() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    target_game_id INT;
    new_avg DECIMAL(3, 1);
BEGIN
    target_game_id := COALESCE(NEW.game_id, OLD.game_id);

    SELECT COALESCE(ROUND(AVG(rating)::numeric, 1), 0.0)
    INTO new_avg
    FROM reviews
    WHERE game_id = target_game_id;

    UPDATE games
    SET rating = new_avg,
        updated_at = NOW()
    WHERE game_id = target_game_id
      AND rating IS DISTINCT FROM new_avg;

    RETURN NULL;
END;
$$;


ALTER FUNCTION public.cascade_recalc_game_rating() OWNER TO postgres;

--
-- Name: comprehensive_audit_log(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.comprehensive_audit_log() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    pk_col TEXT := TG_ARGV[0];
    rec_id INTEGER;
BEGIN
    IF TG_OP = 'DELETE' THEN
        rec_id := (to_jsonb(OLD) ->> pk_col)::INTEGER;
        INSERT INTO audit_log (table_name, operation, record_id, old_values, changed_by)
        VALUES (TG_TABLE_NAME, TG_OP, rec_id, to_jsonb(OLD), current_user);
        RETURN OLD;

    ELSIF TG_OP = 'UPDATE' THEN
        rec_id := (to_jsonb(NEW) ->> pk_col)::INTEGER;
        INSERT INTO audit_log (table_name, operation, record_id, old_values, new_values, changed_by)
        VALUES (TG_TABLE_NAME, TG_OP, rec_id, to_jsonb(OLD), to_jsonb(NEW), current_user);
        RETURN NEW;

    ELSIF TG_OP = 'INSERT' THEN
        rec_id := (to_jsonb(NEW) ->> pk_col)::INTEGER;
        INSERT INTO audit_log (table_name, operation, record_id, new_values, changed_by)
        VALUES (TG_TABLE_NAME, TG_OP, rec_id, to_jsonb(NEW), current_user);
        RETURN NEW;
    END IF;
    RETURN NULL;
END;
$$;


ALTER FUNCTION public.comprehensive_audit_log() OWNER TO postgres;

--
-- Name: log_player_basic(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.log_player_basic() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    INSERT INTO audit_log (table_name, operation, record_id, new_values, changed_by)
    VALUES ('players', TG_OP, NEW.player_id, to_jsonb(NEW), current_user);
    RETURN NEW;
END;
$$;


ALTER FUNCTION public.log_player_basic() OWNER TO postgres;

--
-- Name: maintain_database(); Type: PROCEDURE; Schema: public; Owner: postgres
--

CREATE PROCEDURE public.maintain_database()
    LANGUAGE plpgsql
    AS $$
DECLARE
    tbl RECORD;
    tbl_count INT := 0;
BEGIN
    -- 1. Оновлення статистики оптимізатора для всіх таблиць
    ANALYZE;

    -- 2. Перебудова індексів для кожної таблиці схеми public
    --    (REINDEX TABLE дозволений всередині процедури, на відміну від VACUUM / REINDEX DATABASE)
    FOR tbl IN
        SELECT schemaname, tablename
        FROM pg_tables
        WHERE schemaname = 'public'
        ORDER BY tablename
    LOOP
        EXECUTE format('REINDEX TABLE %I.%I', tbl.schemaname, tbl.tablename);
        tbl_count := tbl_count + 1;
    END LOOP;

    -- 3. Запис факту обслуговування у журнал
    INSERT INTO maintenance_log (operation, tables_processed, executed_by)
    VALUES ('ANALYZE + REINDEX TABLE (all public tables)', tbl_count, current_user);

    RAISE NOTICE 'Автоматичне обслуговування завершено: оновлено статистику та перебудовано індекси для % таблиць.', tbl_count;
END;
$$;


ALTER PROCEDURE public.maintain_database() OWNER TO postgres;

--
-- Name: refresh_daily_game_sales(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.refresh_daily_game_sales() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    REFRESH MATERIALIZED VIEW CONCURRENTLY mv_daily_game_sales;
    RETURN NULL;
END;
$$;


ALTER FUNCTION public.refresh_daily_game_sales() OWNER TO postgres;

--
-- Name: validate_player_data(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.validate_player_data() RETURNS trigger
    LANGUAGE plpgsql
    AS $_$
BEGIN
    IF NEW.username IS NULL OR length(trim(NEW.username)) < 3 THEN
        RAISE EXCEPTION 'Некоректний username "%": мінімальна довжина — 3 символи.', NEW.username;
    END IF;

    IF NEW.username ~ '\s' THEN
        RAISE EXCEPTION 'Некоректний username "%": пробіли заборонені.', NEW.username;
    END IF;

    IF NEW.email !~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' THEN
        RAISE EXCEPTION 'Некоректний формат email: "%".', NEW.email;
    END IF;

    IF NEW.wallet_balance < 0 OR NEW.wallet_balance > 1000000 THEN
        RAISE EXCEPTION 'Неприпустимий баланс гаманця: % (дозволено від 0 до 1 000 000).', NEW.wallet_balance;
    END IF;

    NEW.email := lower(trim(NEW.email));
    RETURN NEW;
END;
$_$;


ALTER FUNCTION public.validate_player_data() OWNER TO postgres;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: players; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.players (
    player_id integer NOT NULL,
    username character varying(60) NOT NULL,
    email character varying(120) NOT NULL,
    country character varying(60) NOT NULL,
    steam_level integer DEFAULT 1 NOT NULL,
    wallet_balance numeric(10,2) DEFAULT 0.00 NOT NULL,
    registration_date date DEFAULT CURRENT_DATE NOT NULL,
    status character varying(20) DEFAULT 'Active'::character varying NOT NULL,
    CONSTRAINT players_status_check CHECK (((status)::text = ANY ((ARRAY['Active'::character varying, 'Away'::character varying, 'Banned'::character varying])::text[]))),
    CONSTRAINT players_steam_level_check CHECK (((steam_level >= 1) AND (steam_level <= 5000))),
    CONSTRAINT players_wallet_balance_check CHECK ((wallet_balance >= (0)::numeric))
);


ALTER TABLE public.players OWNER TO postgres;

--
-- Name: active_steam_players; Type: VIEW; Schema: public; Owner: postgres
--

CREATE VIEW public.active_steam_players AS
 SELECT player_id,
    username,
    email,
    country,
    steam_level,
    wallet_balance,
    registration_date
   FROM public.players
  WHERE ((status)::text = 'Active'::text);


ALTER VIEW public.active_steam_players OWNER TO postgres;

--
-- Name: audit_log; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.audit_log (
    log_id integer NOT NULL,
    table_name character varying(50) NOT NULL,
    operation character varying(10) NOT NULL,
    record_id integer,
    old_values jsonb,
    new_values jsonb,
    changed_by character varying(100) DEFAULT CURRENT_USER NOT NULL,
    changed_at timestamp without time zone DEFAULT now() NOT NULL,
    CONSTRAINT audit_log_operation_check CHECK (((operation)::text = ANY ((ARRAY['INSERT'::character varying, 'UPDATE'::character varying, 'DELETE'::character varying])::text[])))
);


ALTER TABLE public.audit_log OWNER TO postgres;

--
-- Name: audit_log_log_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.audit_log_log_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.audit_log_log_id_seq OWNER TO postgres;

--
-- Name: audit_log_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.audit_log_log_id_seq OWNED BY public.audit_log.log_id;


--
-- Name: developers; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.developers (
    developer_id integer NOT NULL,
    name character varying(100) NOT NULL,
    country character varying(60) NOT NULL,
    founded_year integer,
    website character varying(200),
    avg_game_rating numeric(3,1) DEFAULT 0.0,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT developers_founded_year_check CHECK (((founded_year >= 1970) AND ((founded_year)::numeric <= EXTRACT(year FROM CURRENT_DATE))))
);


ALTER TABLE public.developers OWNER TO postgres;

--
-- Name: games; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.games (
    game_id integer NOT NULL,
    app_id integer NOT NULL,
    title character varying(150) NOT NULL,
    developer_id integer NOT NULL,
    genre_id integer NOT NULL,
    release_year integer NOT NULL,
    price numeric(10,2) DEFAULT 0.00 NOT NULL,
    discount_percent integer DEFAULT 0 NOT NULL,
    current_players integer DEFAULT 0 NOT NULL,
    peak_players integer DEFAULT 0 NOT NULL,
    rating numeric(3,1),
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT games_app_id_check CHECK ((app_id > 0)),
    CONSTRAINT games_check CHECK ((peak_players >= current_players)),
    CONSTRAINT games_current_players_check CHECK ((current_players >= 0)),
    CONSTRAINT games_discount_percent_check CHECK (((discount_percent >= 0) AND (discount_percent <= 95))),
    CONSTRAINT games_peak_players_check CHECK ((peak_players >= 0)),
    CONSTRAINT games_price_check CHECK ((price >= (0)::numeric)),
    CONSTRAINT games_rating_check CHECK (((rating >= 0.0) AND (rating <= 10.0))),
    CONSTRAINT games_release_year_check CHECK (((release_year >= 1990) AND ((release_year)::numeric <= EXTRACT(year FROM CURRENT_DATE))))
);


ALTER TABLE public.games OWNER TO postgres;

--
-- Name: reviews; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.reviews (
    review_id integer NOT NULL,
    player_id integer NOT NULL,
    game_id integer NOT NULL,
    is_recommended boolean NOT NULL,
    rating integer NOT NULL,
    review_text text NOT NULL,
    helpful_count integer DEFAULT 0 NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT reviews_helpful_count_check CHECK ((helpful_count >= 0)),
    CONSTRAINT reviews_rating_check CHECK (((rating >= 1) AND (rating <= 10)))
);


ALTER TABLE public.reviews OWNER TO postgres;

--
-- Name: developer_games_summary; Type: VIEW; Schema: public; Owner: postgres
--

CREATE VIEW public.developer_games_summary AS
 SELECT d.developer_id,
    d.name AS developer_name,
    d.country,
    count(g.game_id) AS games_count,
    round(avg(g.price), 2) AS avg_game_price,
    round(avg(g.rating), 2) AS avg_game_rating,
    COALESCE(sum(g.current_players), (0)::bigint) AS total_online_players,
    (COALESCE(sum(r_stats.reviews_cnt), (0)::numeric))::bigint AS total_reviews
   FROM ((public.developers d
     LEFT JOIN public.games g ON ((d.developer_id = g.developer_id)))
     LEFT JOIN ( SELECT reviews.game_id,
            count(*) AS reviews_cnt
           FROM public.reviews
          GROUP BY reviews.game_id) r_stats ON ((g.game_id = r_stats.game_id)))
  GROUP BY d.developer_id, d.name, d.country;


ALTER VIEW public.developer_games_summary OWNER TO postgres;

--
-- Name: developers_developer_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.developers_developer_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.developers_developer_id_seq OWNER TO postgres;

--
-- Name: developers_developer_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.developers_developer_id_seq OWNED BY public.developers.developer_id;


--
-- Name: games_game_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.games_game_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.games_game_id_seq OWNER TO postgres;

--
-- Name: games_game_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.games_game_id_seq OWNED BY public.games.game_id;


--
-- Name: genres; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.genres (
    genre_id integer NOT NULL,
    name character varying(60) NOT NULL,
    description text
);


ALTER TABLE public.genres OWNER TO postgres;

--
-- Name: genres_genre_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.genres_genre_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.genres_genre_id_seq OWNER TO postgres;

--
-- Name: genres_genre_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.genres_genre_id_seq OWNED BY public.genres.genre_id;


--
-- Name: maintenance_log; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.maintenance_log (
    log_id integer NOT NULL,
    operation text NOT NULL,
    tables_processed integer DEFAULT 0 NOT NULL,
    executed_by character varying(100) DEFAULT CURRENT_USER NOT NULL,
    executed_at timestamp without time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.maintenance_log OWNER TO postgres;

--
-- Name: maintenance_log_log_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.maintenance_log_log_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.maintenance_log_log_id_seq OWNER TO postgres;

--
-- Name: maintenance_log_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.maintenance_log_log_id_seq OWNED BY public.maintenance_log.log_id;


--
-- Name: player_library; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.player_library (
    library_id integer NOT NULL,
    player_id integer NOT NULL,
    game_id integer NOT NULL,
    purchase_date date DEFAULT CURRENT_DATE NOT NULL,
    purchase_price numeric(10,2) DEFAULT 0.00 NOT NULL,
    hours_played numeric(8,1) DEFAULT 0.0 NOT NULL,
    achievements_unlocked integer DEFAULT 0 NOT NULL,
    last_played timestamp without time zone,
    CONSTRAINT player_library_achievements_unlocked_check CHECK ((achievements_unlocked >= 0)),
    CONSTRAINT player_library_hours_played_check CHECK ((hours_played >= (0)::numeric)),
    CONSTRAINT player_library_purchase_price_check CHECK ((purchase_price >= (0)::numeric))
);


ALTER TABLE public.player_library OWNER TO postgres;

--
-- Name: mv_daily_game_sales; Type: MATERIALIZED VIEW; Schema: public; Owner: postgres
--

CREATE MATERIALIZED VIEW public.mv_daily_game_sales AS
 SELECT purchase_date AS sale_date,
    count(*) AS purchases_count,
    round(sum(purchase_price), 2) AS daily_revenue,
    round(avg(purchase_price), 2) AS avg_purchase_price,
    round(sum(hours_played), 1) AS total_hours_played
   FROM public.player_library
  GROUP BY purchase_date
  WITH NO DATA;


ALTER MATERIALIZED VIEW public.mv_daily_game_sales OWNER TO postgres;

--
-- Name: player_contacts_view; Type: VIEW; Schema: public; Owner: postgres
--

CREATE VIEW public.player_contacts_view AS
 SELECT p.player_id,
    p.username,
    p.email,
    p.country,
    p.status,
    count(pl.library_id) AS owned_games
   FROM (public.players p
     LEFT JOIN public.player_library pl ON ((p.player_id = pl.player_id)))
  WHERE ((p.status)::text <> 'Banned'::text)
  GROUP BY p.player_id, p.username, p.email, p.country, p.status;


ALTER VIEW public.player_contacts_view OWNER TO postgres;

--
-- Name: player_library_library_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.player_library_library_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.player_library_library_id_seq OWNER TO postgres;

--
-- Name: player_library_library_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.player_library_library_id_seq OWNED BY public.player_library.library_id;


--
-- Name: players_player_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.players_player_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.players_player_id_seq OWNER TO postgres;

--
-- Name: players_player_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.players_player_id_seq OWNED BY public.players.player_id;


--
-- Name: reviews_review_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.reviews_review_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.reviews_review_id_seq OWNER TO postgres;

--
-- Name: reviews_review_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.reviews_review_id_seq OWNED BY public.reviews.review_id;


--
-- Name: audit_log log_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.audit_log ALTER COLUMN log_id SET DEFAULT nextval('public.audit_log_log_id_seq'::regclass);


--
-- Name: developers developer_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.developers ALTER COLUMN developer_id SET DEFAULT nextval('public.developers_developer_id_seq'::regclass);


--
-- Name: games game_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.games ALTER COLUMN game_id SET DEFAULT nextval('public.games_game_id_seq'::regclass);


--
-- Name: genres genre_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.genres ALTER COLUMN genre_id SET DEFAULT nextval('public.genres_genre_id_seq'::regclass);


--
-- Name: maintenance_log log_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.maintenance_log ALTER COLUMN log_id SET DEFAULT nextval('public.maintenance_log_log_id_seq'::regclass);


--
-- Name: player_library library_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.player_library ALTER COLUMN library_id SET DEFAULT nextval('public.player_library_library_id_seq'::regclass);


--
-- Name: players player_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.players ALTER COLUMN player_id SET DEFAULT nextval('public.players_player_id_seq'::regclass);


--
-- Name: reviews review_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.reviews ALTER COLUMN review_id SET DEFAULT nextval('public.reviews_review_id_seq'::regclass);


--
-- Name: audit_log audit_log_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.audit_log
    ADD CONSTRAINT audit_log_pkey PRIMARY KEY (log_id);


--
-- Name: developers developers_name_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.developers
    ADD CONSTRAINT developers_name_key UNIQUE (name);


--
-- Name: developers developers_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.developers
    ADD CONSTRAINT developers_pkey PRIMARY KEY (developer_id);


--
-- Name: games games_app_id_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.games
    ADD CONSTRAINT games_app_id_key UNIQUE (app_id);


--
-- Name: games games_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.games
    ADD CONSTRAINT games_pkey PRIMARY KEY (game_id);


--
-- Name: genres genres_name_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.genres
    ADD CONSTRAINT genres_name_key UNIQUE (name);


--
-- Name: genres genres_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.genres
    ADD CONSTRAINT genres_pkey PRIMARY KEY (genre_id);


--
-- Name: maintenance_log maintenance_log_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.maintenance_log
    ADD CONSTRAINT maintenance_log_pkey PRIMARY KEY (log_id);


--
-- Name: player_library player_library_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.player_library
    ADD CONSTRAINT player_library_pkey PRIMARY KEY (library_id);


--
-- Name: player_library player_library_player_id_game_id_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.player_library
    ADD CONSTRAINT player_library_player_id_game_id_key UNIQUE (player_id, game_id);


--
-- Name: players players_email_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.players
    ADD CONSTRAINT players_email_key UNIQUE (email);


--
-- Name: players players_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.players
    ADD CONSTRAINT players_pkey PRIMARY KEY (player_id);


--
-- Name: players players_username_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.players
    ADD CONSTRAINT players_username_key UNIQUE (username);


--
-- Name: reviews reviews_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.reviews
    ADD CONSTRAINT reviews_pkey PRIMARY KEY (review_id);


--
-- Name: reviews reviews_player_id_game_id_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.reviews
    ADD CONSTRAINT reviews_player_id_game_id_key UNIQUE (player_id, game_id);


--
-- Name: idx_audit_log_table_time; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_audit_log_table_time ON public.audit_log USING btree (table_name, changed_at DESC);


--
-- Name: idx_library_game_hours; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_library_game_hours ON public.player_library USING btree (game_id, hours_played DESC);


--
-- Name: idx_library_paid_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_library_paid_date ON public.player_library USING btree (purchase_date, game_id) WHERE (purchase_price > (0)::numeric);


--
-- Name: idx_mv_daily_game_sales_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX idx_mv_daily_game_sales_date ON public.mv_daily_game_sales USING btree (sale_date);


--
-- Name: idx_players_banned_wallet; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_players_banned_wallet ON public.players USING btree (wallet_balance DESC) WHERE ((status)::text = 'Banned'::text);


--
-- Name: idx_players_country_regdate; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_players_country_regdate ON public.players USING btree (country, registration_date);


--
-- Name: idx_reviews_game_rating_helpful; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_reviews_game_rating_helpful ON public.reviews USING btree (game_id, rating DESC, helpful_count DESC);


--
-- Name: player_contacts_view player_contacts_update; Type: RULE; Schema: public; Owner: postgres
--

CREATE RULE player_contacts_update AS
    ON UPDATE TO public.player_contacts_view DO INSTEAD  UPDATE public.players SET email = new.email, country = new.country, status = new.status
  WHERE (players.player_id = old.player_id);


--
-- Name: games trg_cascade_game_to_developer; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_cascade_game_to_developer AFTER UPDATE OF rating ON public.games FOR EACH ROW EXECUTE FUNCTION public.cascade_recalc_developer_rating();


--
-- Name: reviews trg_cascade_review_to_game; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_cascade_review_to_game AFTER INSERT OR DELETE OR UPDATE ON public.reviews FOR EACH ROW EXECUTE FUNCTION public.cascade_recalc_game_rating();


--
-- Name: players trg_players_comprehensive_audit; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_players_comprehensive_audit AFTER INSERT OR DELETE OR UPDATE ON public.players FOR EACH ROW EXECUTE FUNCTION public.comprehensive_audit_log('player_id');


--
-- Name: player_library trg_refresh_daily_game_sales; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_refresh_daily_game_sales AFTER INSERT OR DELETE OR UPDATE ON public.player_library FOR EACH STATEMENT EXECUTE FUNCTION public.refresh_daily_game_sales();


--
-- Name: players trg_validate_player; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_validate_player BEFORE INSERT OR UPDATE ON public.players FOR EACH ROW EXECUTE FUNCTION public.validate_player_data();


--
-- Name: games games_developer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.games
    ADD CONSTRAINT games_developer_id_fkey FOREIGN KEY (developer_id) REFERENCES public.developers(developer_id) ON DELETE RESTRICT;


--
-- Name: games games_genre_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.games
    ADD CONSTRAINT games_genre_id_fkey FOREIGN KEY (genre_id) REFERENCES public.genres(genre_id) ON DELETE RESTRICT;


--
-- Name: player_library player_library_game_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.player_library
    ADD CONSTRAINT player_library_game_id_fkey FOREIGN KEY (game_id) REFERENCES public.games(game_id) ON DELETE CASCADE;


--
-- Name: player_library player_library_player_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.player_library
    ADD CONSTRAINT player_library_player_id_fkey FOREIGN KEY (player_id) REFERENCES public.players(player_id) ON DELETE CASCADE;


--
-- Name: reviews reviews_game_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.reviews
    ADD CONSTRAINT reviews_game_id_fkey FOREIGN KEY (game_id) REFERENCES public.games(game_id) ON DELETE CASCADE;


--
-- Name: reviews reviews_player_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.reviews
    ADD CONSTRAINT reviews_player_id_fkey FOREIGN KEY (player_id) REFERENCES public.players(player_id) ON DELETE CASCADE;


--
-- Name: SCHEMA public; Type: ACL; Schema: -; Owner: pg_database_owner
--

GRANT USAGE ON SCHEMA public TO report_viewer;
GRANT USAGE ON SCHEMA public TO role_steam_viewer;
GRANT ALL ON SCHEMA public TO role_steam_admin;


--
-- Name: FUNCTION cascade_recalc_developer_rating(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.cascade_recalc_developer_rating() TO role_steam_admin;


--
-- Name: FUNCTION cascade_recalc_game_rating(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.cascade_recalc_game_rating() TO role_steam_admin;


--
-- Name: FUNCTION comprehensive_audit_log(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.comprehensive_audit_log() TO role_steam_admin;


--
-- Name: FUNCTION log_player_basic(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.log_player_basic() TO role_steam_admin;


--
-- Name: PROCEDURE maintain_database(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON PROCEDURE public.maintain_database() TO role_steam_admin;


--
-- Name: FUNCTION refresh_daily_game_sales(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.refresh_daily_game_sales() TO role_steam_admin;


--
-- Name: FUNCTION validate_player_data(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.validate_player_data() TO role_steam_admin;


--
-- Name: TABLE players; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT ON TABLE public.players TO role_steam_viewer;
GRANT INSERT,UPDATE ON TABLE public.players TO role_steam_moderator;
GRANT ALL ON TABLE public.players TO role_steam_admin;


--
-- Name: TABLE active_steam_players; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT ON TABLE public.active_steam_players TO report_viewer;
GRANT SELECT ON TABLE public.active_steam_players TO role_steam_viewer;
GRANT ALL ON TABLE public.active_steam_players TO role_steam_admin;


--
-- Name: TABLE audit_log; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT ON TABLE public.audit_log TO role_steam_viewer;
GRANT INSERT ON TABLE public.audit_log TO role_steam_moderator;
GRANT ALL ON TABLE public.audit_log TO role_steam_admin;


--
-- Name: SEQUENCE audit_log_log_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,USAGE ON SEQUENCE public.audit_log_log_id_seq TO role_steam_moderator;
GRANT ALL ON SEQUENCE public.audit_log_log_id_seq TO role_steam_admin;


--
-- Name: TABLE developers; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT ON TABLE public.developers TO report_viewer;
GRANT SELECT ON TABLE public.developers TO role_steam_viewer;
GRANT ALL ON TABLE public.developers TO role_steam_admin;


--
-- Name: TABLE games; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT ON TABLE public.games TO report_viewer;
GRANT SELECT ON TABLE public.games TO role_steam_viewer;
GRANT INSERT,UPDATE ON TABLE public.games TO role_steam_moderator;
GRANT ALL ON TABLE public.games TO role_steam_admin;


--
-- Name: TABLE reviews; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT ON TABLE public.reviews TO role_steam_viewer;
GRANT INSERT,UPDATE ON TABLE public.reviews TO role_steam_moderator;
GRANT ALL ON TABLE public.reviews TO role_steam_admin;


--
-- Name: TABLE developer_games_summary; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT ON TABLE public.developer_games_summary TO report_viewer;
GRANT SELECT ON TABLE public.developer_games_summary TO role_steam_viewer;
GRANT ALL ON TABLE public.developer_games_summary TO role_steam_admin;


--
-- Name: SEQUENCE developers_developer_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,USAGE ON SEQUENCE public.developers_developer_id_seq TO role_steam_moderator;
GRANT ALL ON SEQUENCE public.developers_developer_id_seq TO role_steam_admin;


--
-- Name: SEQUENCE games_game_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,USAGE ON SEQUENCE public.games_game_id_seq TO role_steam_moderator;
GRANT ALL ON SEQUENCE public.games_game_id_seq TO role_steam_admin;


--
-- Name: TABLE genres; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT ON TABLE public.genres TO report_viewer;
GRANT SELECT ON TABLE public.genres TO role_steam_viewer;
GRANT ALL ON TABLE public.genres TO role_steam_admin;


--
-- Name: SEQUENCE genres_genre_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,USAGE ON SEQUENCE public.genres_genre_id_seq TO role_steam_moderator;
GRANT ALL ON SEQUENCE public.genres_genre_id_seq TO role_steam_admin;


--
-- Name: TABLE maintenance_log; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT ON TABLE public.maintenance_log TO role_steam_viewer;
GRANT ALL ON TABLE public.maintenance_log TO role_steam_admin;


--
-- Name: SEQUENCE maintenance_log_log_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,USAGE ON SEQUENCE public.maintenance_log_log_id_seq TO role_steam_moderator;


--
-- Name: TABLE player_library; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT ON TABLE public.player_library TO role_steam_viewer;
GRANT INSERT,UPDATE ON TABLE public.player_library TO role_steam_moderator;
GRANT ALL ON TABLE public.player_library TO role_steam_admin;


--
-- Name: TABLE mv_daily_game_sales; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT ON TABLE public.mv_daily_game_sales TO role_steam_viewer;
GRANT ALL ON TABLE public.mv_daily_game_sales TO role_steam_admin;


--
-- Name: TABLE player_contacts_view; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT ON TABLE public.player_contacts_view TO role_steam_viewer;
GRANT ALL ON TABLE public.player_contacts_view TO role_steam_admin;


--
-- Name: SEQUENCE player_library_library_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,USAGE ON SEQUENCE public.player_library_library_id_seq TO role_steam_moderator;
GRANT ALL ON SEQUENCE public.player_library_library_id_seq TO role_steam_admin;


--
-- Name: SEQUENCE players_player_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,USAGE ON SEQUENCE public.players_player_id_seq TO role_steam_moderator;
GRANT ALL ON SEQUENCE public.players_player_id_seq TO role_steam_admin;


--
-- Name: SEQUENCE reviews_review_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,USAGE ON SEQUENCE public.reviews_review_id_seq TO role_steam_moderator;
GRANT ALL ON SEQUENCE public.reviews_review_id_seq TO role_steam_admin;


--
-- Name: DEFAULT PRIVILEGES FOR SEQUENCES; Type: DEFAULT ACL; Schema: public; Owner: postgres
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT,USAGE ON SEQUENCES TO role_steam_moderator;


--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: postgres
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT ON TABLES TO role_steam_viewer;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO role_steam_admin;


--
-- PostgreSQL database dump complete
--

\unrestrict skIDAFotSgZoyAqD979X7r2rbtlnn5gBFyCqVPnz8caqMAnEYkO6Waa7T5FItG1

