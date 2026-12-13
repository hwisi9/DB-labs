// Клієнтська валідація форм (Рівень 3)
document.addEventListener('DOMContentLoaded', () => {
    const showError = (input, message) => {
        input.classList.add('input-invalid');
        let err = input.parentElement.querySelector('.field-error');
        if (!err) {
            err = document.createElement('span');
            err.className = 'field-error';
            input.parentElement.appendChild(err);
        }
        err.textContent = message;
    };

    const clearErrors = (form) => {
        form.querySelectorAll('.input-invalid').forEach(el => el.classList.remove('input-invalid'));
        form.querySelectorAll('.field-error').forEach(el => el.remove());
    };

    // Валідація форми додавання / редагування гри
    const gameForm = document.getElementById('game-form');
    if (gameForm) {
        gameForm.addEventListener('submit', (e) => {
            clearErrors(gameForm);
            let valid = true;
            const currentYear = new Date().getFullYear();

            const title = gameForm.querySelector('[name="title"]');
            if (title && title.value.trim().length < 2) {
                showError(title, 'Назва гри повинна містити щонайменше 2 символи.');
                valid = false;
            }

            const appId = gameForm.querySelector('[name="app_id"]');
            if (appId && (!/^\d+$/.test(appId.value) || Number(appId.value) <= 0)) {
                showError(appId, 'Steam App ID має бути додатним цілим числом.');
                valid = false;
            }

            const year = gameForm.querySelector('[name="release_year"]');
            if (year) {
                const y = Number(year.value);
                if (isNaN(y) || y < 1990 || y > currentYear) {
                    showError(year, `Рік релізу має бути між 1990 та ${currentYear}.`);
                    valid = false;
                }
            }

            const price = gameForm.querySelector('[name="price"]');
            if (price && (isNaN(Number(price.value)) || Number(price.value) < 0)) {
                showError(price, 'Ціна не може бути відʼємною.');
                valid = false;
            }

            const discount = gameForm.querySelector('[name="discount_percent"]');
            if (discount) {
                const d = Number(discount.value);
                if (isNaN(d) || d < 0 || d > 95) {
                    showError(discount, 'Знижка має бути від 0 до 95%.');
                    valid = false;
                }
            }

            const rating = gameForm.querySelector('[name="rating"]');
            if (rating) {
                const r = Number(rating.value);
                if (isNaN(r) || r < 0 || r > 10) {
                    showError(rating, 'Рейтинг має бути у межах від 0.0 до 10.0.');
                    valid = false;
                }
            }

            if (!valid) {
                e.preventDefault();
            }
        });
    }

    // Валідація форми реєстрації
    const registerForm = document.getElementById('register-form');
    if (registerForm) {
        registerForm.addEventListener('submit', (e) => {
            clearErrors(registerForm);
            let valid = true;

            const username = registerForm.querySelector('[name="username"]');
            if (username.value.trim().length < 3) {
                showError(username, 'Логін має містити мінімум 3 символи.');
                valid = false;
            }

            const email = registerForm.querySelector('[name="email"]');
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) {
                showError(email, 'Введіть коректну email-адресу.');
                valid = false;
            }

            const pw = registerForm.querySelector('[name="password"]');
            const confirm = registerForm.querySelector('[name="confirm_password"]');
            if (pw.value.length < 6) {
                showError(pw, 'Пароль має містити щонайменше 6 символів.');
                valid = false;
            }
            if (pw.value !== confirm.value) {
                showError(confirm, 'Паролі не співпадають.');
                valid = false;
            }

            if (!valid) {
                e.preventDefault();
            }
        });
    }
});
