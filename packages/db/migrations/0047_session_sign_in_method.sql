-- How each session was opened (PASSWORD, PROVIDER, THAID); NULL for sessions opened before this column.
ALTER TABLE user_session ADD COLUMN IF NOT EXISTS sign_in_method VARCHAR(16) NULL;
