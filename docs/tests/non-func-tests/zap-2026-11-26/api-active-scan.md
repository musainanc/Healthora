# ZAP Scanning Report

ZAP by [Checkmarx](https://checkmarx.com/).


## Summary of Alerts

| Risk Level | Number of Alerts |
| --- | --- |
| High | 0 |
| Medium | 0 |
| Low | 0 |
| Informational | 2 |




## Insights

| Level | Reason | Site | Description | Statistic |
| --- | --- | --- | --- | --- |
| Medium | Exceeded High | http://host.docker.internal:3006 | Percentage of responses with status code 4xx | 81 % |
| Low | Warning |  | ZAP warnings logged - see the zap.log file for details | 15    |
| Info | Informational | http://host.docker.internal:3006 | Percentage of responses with status code 2xx | 18 % |
| Info | Informational | http://host.docker.internal:3006 | Percentage of endpoints with content type application/json | 100 % |
| Info | Informational | http://host.docker.internal:3006 | Percentage of endpoints with method DELETE | 7 % |
| Info | Informational | http://host.docker.internal:3006 | Percentage of endpoints with method GET | 62 % |
| Info | Informational | http://host.docker.internal:3006 | Percentage of endpoints with method PATCH | 2 % |
| Info | Informational | http://host.docker.internal:3006 | Percentage of endpoints with method POST | 22 % |
| Info | Informational | http://host.docker.internal:3006 | Percentage of endpoints with method PUT | 5 % |
| Info | Informational | http://host.docker.internal:3006 | Count of total endpoints | 80    |







## Alerts

| Name | Risk Level | Number of Instances |
| --- | --- | --- |
| A Client Error response code was returned by the server | Informational | 72 |
| Non-Storable Content | Informational | Systemic |




## Alert Detail



### [ A Client Error response code was returned by the server ](https://www.zaproxy.org/docs/alerts/100000/)



##### Informational (High)

### Description

A response code of 404 was returned by the server.
This may indicate that the application is failing to handle unexpected input correctly.
Raised by the 'Alert on HTTP Response Code Error' script

* URL: http://host.docker.internal:3006/api/v1/ai/conversations/1/
  * Node Name: `http://host.docker.internal:3006/api/v1/ai/conversations/1/`
  * Method: `DELETE`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/plans/1
  * Node Name: `http://host.docker.internal:3006/api/v1/plans/1`
  * Method: `DELETE`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/plans/1/
  * Node Name: `http://host.docker.internal:3006/api/v1/plans/1/`
  * Method: `DELETE`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/weights/1/
  * Node Name: `http://host.docker.internal:3006/api/v1/weights/1/`
  * Method: `DELETE`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006
  * Node Name: `http://host.docker.internal:3006`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/
  * Node Name: `http://host.docker.internal:3006/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/4143359754183768305
  * Node Name: `http://host.docker.internal:3006/4143359754183768305`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api
  * Node Name: `http://host.docker.internal:3006/api`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/
  * Node Name: `http://host.docker.internal:3006/api/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/8810232715964280033
  * Node Name: `http://host.docker.internal:3006/api/8810232715964280033`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1
  * Node Name: `http://host.docker.internal:3006/api/v1`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/
  * Node Name: `http://host.docker.internal:3006/api/v1/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/7619845667036738993
  * Node Name: `http://host.docker.internal:3006/api/v1/7619845667036738993`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/ai
  * Node Name: `http://host.docker.internal:3006/api/v1/ai`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/ai/
  * Node Name: `http://host.docker.internal:3006/api/v1/ai/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/ai/580927116119603027
  * Node Name: `http://host.docker.internal:3006/api/v1/ai/580927116119603027`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/ai/conversations/1
  * Node Name: `http://host.docker.internal:3006/api/v1/ai/conversations/1`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/ai/conversations/1/
  * Node Name: `http://host.docker.internal:3006/api/v1/ai/conversations/1/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/ai/conversations/1/1766351346100100864
  * Node Name: `http://host.docker.internal:3006/api/v1/ai/conversations/1/1766351346100100864`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/ai/conversations/1/actuator/health
  * Node Name: `http://host.docker.internal:3006/api/v1/ai/conversations/1/actuator/health`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/ai/conversations/1/messages
  * Node Name: `http://host.docker.internal:3006/api/v1/ai/conversations/1/messages`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/ai/conversations/1/messages/
  * Node Name: `http://host.docker.internal:3006/api/v1/ai/conversations/1/messages/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/ai/conversations/2571671869573402941
  * Node Name: `http://host.docker.internal:3006/api/v1/ai/conversations/2571671869573402941`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/auth
  * Node Name: `http://host.docker.internal:3006/api/v1/auth`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/auth/
  * Node Name: `http://host.docker.internal:3006/api/v1/auth/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/auth/3108384761090624562
  * Node Name: `http://host.docker.internal:3006/api/v1/auth/3108384761090624562`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/calendar%3Ffrom=2026-11-01&=
  * Node Name: `http://host.docker.internal:3006/api/v1/calendar (from)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `422`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/calendar%3Ffrom=http%253A%252F%252Fwww.google.com%252F&to=2026-11-26
  * Node Name: `http://host.docker.internal:3006/api/v1/calendar (from,to)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `422`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/calendar%3F=&to=2026-11-26
  * Node Name: `http://host.docker.internal:3006/api/v1/calendar (to)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `422`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/calendar/
  * Node Name: `http://host.docker.internal:3006/api/v1/calendar/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `422`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/check-ins
  * Node Name: `http://host.docker.internal:3006/api/v1/check-ins`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `422`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/check-ins%3Ffrom=2026-11-01&=
  * Node Name: `http://host.docker.internal:3006/api/v1/check-ins (from)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `422`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/check-ins%3Ffrom=http%253A%252F%252Fwww.google.com%252F&to=2026-11-26
  * Node Name: `http://host.docker.internal:3006/api/v1/check-ins (from,to)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `422`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/check-ins%3F=&to=2026-11-26
  * Node Name: `http://host.docker.internal:3006/api/v1/check-ins (to)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `422`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/check-ins/
  * Node Name: `http://host.docker.internal:3006/api/v1/check-ins/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `422`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/check-ins/5137208496814850340
  * Node Name: `http://host.docker.internal:3006/api/v1/check-ins/5137208496814850340`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/plans%3FbeforeId=http%253A%252F%252Fwww.google.com%252F
  * Node Name: `http://host.docker.internal:3006/api/v1/plans (beforeId)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `422`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/plans/1
  * Node Name: `http://host.docker.internal:3006/api/v1/plans/1`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/plans/1/
  * Node Name: `http://host.docker.internal:3006/api/v1/plans/1/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/plans/1/8557081501254667400
  * Node Name: `http://host.docker.internal:3006/api/v1/plans/1/8557081501254667400`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/plans/7483391082135789754
  * Node Name: `http://host.docker.internal:3006/api/v1/plans/7483391082135789754`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/profile/6246154583258752518
  * Node Name: `http://host.docker.internal:3006/api/v1/profile/6246154583258752518`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/users
  * Node Name: `http://host.docker.internal:3006/api/v1/users`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/users/
  * Node Name: `http://host.docker.internal:3006/api/v1/users/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/users/5385141235114092027
  * Node Name: `http://host.docker.internal:3006/api/v1/users/5385141235114092027`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/weights/7973278736097255082
  * Node Name: `http://host.docker.internal:3006/api/v1/weights/7973278736097255082`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/weights/1
  * Node Name: `http://host.docker.internal:3006/api/v1/weights/1 ()({weightKg})`
  * Method: `PATCH`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/weights/1
  * Node Name: `http://host.docker.internal:3006/api/v1/weights/1 ()({weightKg})`
  * Method: `PATCH`
  * Parameter: ``
  * Attack: ``
  * Evidence: `422`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/weights/1/
  * Node Name: `http://host.docker.internal:3006/api/v1/weights/1/ ()({weightKg})`
  * Method: `PATCH`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/ai/conversations
  * Node Name: `http://host.docker.internal:3006/api/v1/ai/conversations ()({title})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `422`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/ai/conversations/1/messages
  * Node Name: `http://host.docker.internal:3006/api/v1/ai/conversations/1/messages ()({content,requestId})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/ai/conversations/1/messages
  * Node Name: `http://host.docker.internal:3006/api/v1/ai/conversations/1/messages ()({content,requestId})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `422`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/ai/conversations/1/messages/
  * Node Name: `http://host.docker.internal:3006/api/v1/ai/conversations/1/messages/ ()({content,requestId})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/ai/plan-proposals
  * Node Name: `http://host.docker.internal:3006/api/v1/ai/plan-proposals ()({changeRequest})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `422`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/ai/plan-proposals
  * Node Name: `http://host.docker.internal:3006/api/v1/ai/plan-proposals ()({changeRequest})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `429`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/ai/plan-proposals/
  * Node Name: `http://host.docker.internal:3006/api/v1/ai/plan-proposals/ ()({changeRequest})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `429`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/plans
  * Node Name: `http://host.docker.internal:3006/api/v1/plans ()({"clientRequestId":"zap-save-1","plan":"{"title":"Synthetic","days":[]}"})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/plans/
  * Node Name: `http://host.docker.internal:3006/api/v1/plans/ ()({"clientRequestId":"zap-save-1","plan":"{"title":"Synthetic","days":[]}"})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/plans/1/activate
  * Node Name: `http://host.docker.internal:3006/api/v1/plans/1/activate`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/plans/1/activate/
  * Node Name: `http://host.docker.internal:3006/api/v1/plans/1/activate/`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/weights
  * Node Name: `http://host.docker.internal:3006/api/v1/weights ()({weightKg,measuredAt})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `422`
  * Other Info: ``
* URL: http://host.docker.internal:3006/computeMetadata/v1/
  * Node Name: `http://host.docker.internal:3006/computeMetadata/v1/ ()({content,requestId})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/latest/meta-data/
  * Node Name: `http://host.docker.internal:3006/latest/meta-data/ ()({content,requestId})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/metadata/instance
  * Node Name: `http://host.docker.internal:3006/metadata/instance ()({content,requestId})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/metadata/v1
  * Node Name: `http://host.docker.internal:3006/metadata/v1 ()({content,requestId})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/opc/v1/instance/
  * Node Name: `http://host.docker.internal:3006/opc/v1/instance/ ()({content,requestId})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/opc/v2/instance/
  * Node Name: `http://host.docker.internal:3006/opc/v2/instance/ ()({content,requestId})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/openstack/latest/meta_data.json
  * Node Name: `http://host.docker.internal:3006/openstack/latest/meta_data.json ()({content,requestId})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/check-ins/today
  * Node Name: `http://host.docker.internal:3006/api/v1/check-ins/today ()({followedPlan})`
  * Method: `PUT`
  * Parameter: ``
  * Attack: ``
  * Evidence: `409`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/check-ins/today/
  * Node Name: `http://host.docker.internal:3006/api/v1/check-ins/today/ ()({followedPlan})`
  * Method: `PUT`
  * Parameter: ``
  * Attack: ``
  * Evidence: `409`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/profile
  * Node Name: `http://host.docker.internal:3006/api/v1/profile ()({birthDate,heightCm,sexForCalculation,activityLevel})`
  * Method: `PUT`
  * Parameter: ``
  * Attack: ``
  * Evidence: `422`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/profile/goal
  * Node Name: `http://host.docker.internal:3006/api/v1/profile/goal ()({goalType,targetWeightKg})`
  * Method: `PUT`
  * Parameter: ``
  * Attack: ``
  * Evidence: `422`
  * Other Info: ``


Instances: 72

### Solution



### Reference



#### CWE Id: [ 388 ](https://cwe.mitre.org/data/definitions/388.html)


#### WASC Id: 20

#### Source ID: 4

### [ Non-Storable Content ](https://www.zaproxy.org/docs/alerts/10049/)



##### Informational (Medium)

### Description

The response contents are not storable by caching components such as proxy servers. If the response does not contain sensitive, personal or user-specific information, it may benefit from being stored and cached, to improve performance.

* URL: http://host.docker.internal:3006/api/v1/progress
  * Node Name: `http://host.docker.internal:3006/api/v1/progress`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `no-store`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/ready
  * Node Name: `http://host.docker.internal:3006/api/v1/ready`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `no-store`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/weights
  * Node Name: `http://host.docker.internal:3006/api/v1/weights`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `no-store`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/weights
  * Node Name: `http://host.docker.internal:3006/api/v1/weights ()({weightKg,measuredAt})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `no-store`
  * Other Info: ``
* URL: http://host.docker.internal:3006/api/v1/profile
  * Node Name: `http://host.docker.internal:3006/api/v1/profile ()({birthDate,heightCm,sexForCalculation,activityLevel})`
  * Method: `PUT`
  * Parameter: ``
  * Attack: ``
  * Evidence: `PUT `
  * Other Info: ``

Instances: Systemic


### Solution

The content may be marked as storable by ensuring that the following conditions are satisfied:
The request method must be understood by the cache and defined as being cacheable ("GET", "HEAD", and "POST" are currently defined as cacheable)
The response status code must be understood by the cache (one of the 1XX, 2XX, 3XX, 4XX, or 5XX response classes are generally understood)
The "no-store" cache directive must not appear in the request or response header fields
For caching by "shared" caches such as "proxy" caches, the "private" response directive must not appear in the response
For caching by "shared" caches such as "proxy" caches, the "Authorization" header field must not appear in the request, unless the response explicitly allows it (using one of the "must-revalidate", "public", or "s-maxage" Cache-Control response directives)
In addition to the conditions above, at least one of the following conditions must also be satisfied by the response:
It must contain an "Expires" header field
It must contain a "max-age" response directive
For "shared" caches such as "proxy" caches, it must contain a "s-maxage" response directive
It must contain a "Cache Control Extension" that allows it to be cached
It must have a status code that is defined as cacheable by default (200, 203, 204, 206, 300, 301, 404, 405, 410, 414, 501).

### Reference


* [ https://datatracker.ietf.org/doc/html/rfc7234 ](https://datatracker.ietf.org/doc/html/rfc7234)
* [ https://datatracker.ietf.org/doc/html/rfc7231 ](https://datatracker.ietf.org/doc/html/rfc7231)
* [ https://www.w3.org/Protocols/rfc2616/rfc2616-sec13.html ](https://www.w3.org/Protocols/rfc2616/rfc2616-sec13.html)


#### CWE Id: [ 524 ](https://cwe.mitre.org/data/definitions/524.html)


#### WASC Id: 13

#### Source ID: 3


