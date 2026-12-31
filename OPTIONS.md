# Options

| Tag | Type | Documentation | Default |
| --- | --- | --- | --- |
| port | integer | The application's port | 8000 |
| debug | boolean | The application's debug mode | true |
| auth-access-token | string | The application's access token | |
| database-uri | string | URI of the application database (postgres://, postgresql:// or sqlite://). Empty or unset uses local SQLite. | |
| tray-enable | boolean | Show the system tray icon | false |
| socket-url | string | The application's socket url | ("https:" === window.location.protocol ? "wss:" : "ws:") + "//" + window.location.host |
| logs | object | Log transports | |
| logs.file | object | Daily file log transport | |
| logs.file.enable | boolean | Write logs to the daily file | false |
| logs.sql | object | Application database log transport | |
| logs.sql.enable | boolean | Write logs to the application database | true |
| logs.console | object | Console log transport | |
| logs.console.enable | boolean | Write logs to the console | debug |
| logs.redis | object | Redis log transport | |
| logs.redis.enable | boolean | Write logs to Redis | false |
| logs.redis.host | string | Redis host | |
| logs.redis.port | integer | Redis port | |
| logs.redis.username | string | Redis username | |
| logs.redis.password | string | Redis password | |
| logs.redis.db | integer | Redis database index | |
| logs.redis.tls | boolean | Use TLS for the Redis connection | |
| events | object | Event transports | |
| events.queue-type | string | Event queue type: websocket, kafka, redis, or none | websocket |
| events.kafka | object | Kafka event transport | |
| events.kafka.brokers | string | Kafka broker list | |
| events.kafka.client-id | string | Kafka client identifier | |
| events.kafka.tls | boolean | Use TLS for the Kafka connection | |
| events.redis | object | Redis event transport | |
| events.redis.host | string | Redis host | |
| events.redis.port | integer | Redis port | |
| events.redis.username | string | Redis username | |
| events.redis.password | string | Redis password | |
| events.redis.db | integer | Redis database index | |
| events.redis.tls | boolean | Use TLS for the Redis connection | |
