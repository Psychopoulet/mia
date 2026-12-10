# Options

| Tag | Type | Documentation |
| --- | --- | --- |
| port | integer | The application's port |
| debug | boolean | The application's debug mode |
| auth-access-token | string | The application's access token |
| database-uri | string | URI of the application database (postgres://, postgresql:// or sqlite://). Empty or unset uses local SQLite. |
| tray-enable | boolean | Show the system tray icon |
| logs | object | Log transports |
| logs.file | object | Daily file log transport |
| logs.file.enable | boolean | Write logs to the daily file |
| logs.sql | object | Application database log transport |
| logs.sql.enable | boolean | Write logs to the application database |
| logs.console | object | Console log transport |
| logs.console.enable | boolean | Write logs to the console |
| logs.redis | object | Redis log transport |
| logs.redis.enable | boolean | Write logs to Redis |
| logs.redis.host | string | Redis host |
| logs.redis.port | integer | Redis port |
| logs.redis.username | string | Redis username |
| logs.redis.password | string | Redis password |
| logs.redis.db | integer | Redis database index |
| logs.redis.tls | boolean | Use TLS for the Redis connection |
