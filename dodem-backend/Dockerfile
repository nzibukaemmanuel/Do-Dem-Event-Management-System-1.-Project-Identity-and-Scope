FROM eclipse-temurin:21-jdk AS build
WORKDIR /app
COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN chmod +x mvnw && ./mvnw -q dependency:go-offline
COPY src src
RUN ./mvnw -q -DskipTests package

FROM eclipse-temurin:21-jre
WORKDIR /app
RUN useradd -r -u 1001 dodem
COPY --from=build /app/target/*.jar app.jar
USER dodem
EXPOSE 8090
ENTRYPOINT ["java", "-jar", "app.jar"]
