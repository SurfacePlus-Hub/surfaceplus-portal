delete from sessions where contact_id = 'ct_andrew';
delete from login_codes where contact_id = 'ct_andrew';
delete from auth_attempts where email = 'andrew@surfaceplus.net';
delete from contacts where id = 'ct_andrew' and email = 'andrew@surfaceplus.net';
