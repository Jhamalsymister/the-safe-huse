output "instance_public_ip" {
  value       = aws_instance.the_safe_huse_app.public_ip
  description = "Public IP of the-safe-huse application instance"
}

output "instance_id" {
  value       = aws_instance.the_safe_huse_app.id
  description = "EC2 instance ID"
}

output "vpc_id" {
  value       = aws_vpc.the_safe_huse_vpc.id
  description = "VPC ID"
}

output "subnet_id" {
  value       = aws_subnet.the_safe_huse_subnet.id
  description = "Subnet ID"
}
