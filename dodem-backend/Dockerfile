FROM eclipse-temurin:25-jdk AS build
WORKDIR /app
COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN chmod +x mvnw && ./mvnw -q dependency:go-offline
COPY src src
RUN ./mvnw -q -DskipTests package

FROM eclipse-temurin:25-jre
WORKDIR /app
RUN rm -f /usr/bin/pebble && apt-get update && apt-get -y upgrade && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/* && useradd -r -u 1001 dodem
COPY --from=build /app/target/*.jar app.jar
# Uploads live on a volume: create it owned by the unprivileged user so a fresh named volume is writable.
RUN mkdir -p /data/uploads && chown -R dodem /data
ENV UPLOAD_DIR=/data/uploads
USER dodem
EXPOSE 8090
ENTRYPOINT ["java", "-jar", "app.jar"]
